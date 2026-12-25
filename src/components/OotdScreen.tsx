import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, Plus, Star, X } from 'lucide-react';
import { loadDecryptedMediaBlob, warmMediaCache } from '../lib/clipsApi';
import { fireCozyConfetti } from '../lib/confetti';
import { decryptText } from '../lib/crypto';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import { awardOotdPosted } from '../lib/petApi';
import { notifyPartnerActivity } from '../lib/pushApi';
import { formatError, supabase, type Couple, type OotdPostRow, type OotdReactionRow, type Profile } from '../lib/supabase';
import { formatDateHeader, getLocalDateString, shiftLocalDate } from '../lib/timeline';
import { buildMonthCalendarGrid, formatMonthTitle } from '../lib/visitOotd';
import { OotdComposerModal } from './OotdComposerModal';
import { OotdViewerModal, type DecryptedOotdReaction } from './OotdViewerModal';
import { Portal } from './Portal';
import { trackWeeklyStat } from '../lib/weeklyStatsApi';

interface OotdScreenProps {
  profile: Profile;
  partner: Profile | null;
  couple: Couple;
  aesKey: CryptoKey;
}

type OotdViewMode = 'today' | 'calendar' | 'favorites';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function DecryptedThumb({ post, aesKey }: { post: OotdPostRow; aesKey: CryptoKey }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setFailed(false);
    loadDecryptedMediaBlob({
      storagePath: post.storage_path,
      iv: post.media_iv,
      mimeType: post.mime_type || 'image/jpeg',
      aesKey,
    })
      .then(({ blob }) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [post.id, post.storage_path, post.media_iv, post.mime_type, aesKey]);

  if (failed) {
    return (
      <div className="ootd-thumb-loading">
        <ImageOff size={20} strokeWidth={1.8} aria-hidden="true" />
        <span>Not cached offline</span>
      </div>
    );
  }
  if (!url) {
    return <div className="map-photo-skeleton" aria-label="Loading outfit" />;
  }
  return <img src={url} alt="Outfit" className="ootd-thumb-img" />;
}

export function OotdScreen({ profile, partner, couple, aesKey }: OotdScreenProps) {
  const [todayDate] = useState(() => getLocalDateString());
  const [selectedDate, setSelectedDate] = useState(() => getLocalDateString());
  const [mode, setMode] = useState<OotdViewMode>('today');

  const nowDate = new Date();
  const [calYear, setCalYear] = useState(nowDate.getFullYear());
  const [calMonth, setCalMonth] = useState(nowDate.getMonth());

  const [posts, setPosts] = useState<OotdPostRow[]>([]);
  const [captions, setCaptions] = useState<Record<string, string>>({});
  const [reactions, setReactions] = useState<Record<string, DecryptedOotdReaction[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [viewingPost, setViewingPost] = useState<OotdPostRow | null>(null);
  const [rewardToast, setRewardToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hasHydratedRef = useRef(false);
  const cacheKey = `ootd:${couple.id}`;
  const partnerIds = useMemo(
    () => [couple.partner_a_id, couple.partner_b_id].filter((id): id is string => Boolean(id)),
    [couple.partner_a_id, couple.partner_b_id],
  );

  const decryptCaption = useCallback(
    async (post: OotdPostRow): Promise<string | null> => {
      if (!post.caption_ciphertext || !post.caption_iv) return null;
      try {
        return await decryptText(aesKey, {
          ciphertext: post.caption_ciphertext,
          iv: post.caption_iv,
        });
      } catch {
        return 'Locked';
      }
    },
    [aesKey],
  );

  const decryptReaction = useCallback(
    async (row: OotdReactionRow): Promise<DecryptedOotdReaction> => {
      try {
        const content = await decryptText(aesKey, {
          ciphertext: row.content_ciphertext,
          iv: row.content_iv,
        });
        return { row, content };
      } catch {
        return { row, content: '🔒' };
      }
    },
    [aesKey],
  );

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    hasHydratedRef.current = false;
    const cached = readOfflineCache<{ posts: OotdPostRow[]; reactions: OotdReactionRow[] }>(cacheKey);

    const hydrateAll = async (allPosts: OotdPostRow[], rawReactions: OotdReactionRow[]) => {
      if (!active) return;
      hasHydratedRef.current = true;
      setPosts(allPosts);

      const capEntries = await Promise.all(
        allPosts.map(async (p) => [p.id, await decryptCaption(p)] as const),
      );
      const capMap: Record<string, string> = {};
      for (const [id, text] of capEntries) {
        if (text) capMap[id] = text;
      }
      if (active) setCaptions(capMap);

      const decoded = await Promise.all(rawReactions.map(decryptReaction));
      const grouped: Record<string, DecryptedOotdReaction[]> = {};
      for (const item of decoded) {
        if (!grouped[item.row.post_id]) grouped[item.row.post_id] = [];
        grouped[item.row.post_id].push(item);
      }
      if (active) setReactions(grouped);
    };

    const loadAll = async () => {
      if (cached) {
        await hydrateAll(cached.posts ?? [], cached.reactions ?? []);
        if (active) setLoading(false);
      } else {
        setLoading(true);
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (active) setLoading(false);
        return;
      }

      setError(null);
      try {
        const { data: postData, error: postErr } = await supabase!
          .from('ootd_posts')
          .select('*')
          .eq('couple_id', couple.id)
          .order('local_date', { ascending: false });
        if (postErr) throw postErr;

        const allPosts = (postData ?? []) as OotdPostRow[];
        let rawReactions: OotdReactionRow[] = [];

        if (allPosts.length > 0) {
          const { data: reactData, error: reactErr } = await supabase!
            .from('ootd_reactions')
            .select('*')
            .eq('couple_id', couple.id)
            .order('created_at', { ascending: true });
          if (reactErr) throw reactErr;
          rawReactions = (reactData ?? []) as OotdReactionRow[];
        }

        await hydrateAll(allPosts, rawReactions);
        writeOfflineCache(cacheKey, { posts: allPosts, reactions: rawReactions });
        const favPaths = allPosts.filter((p) => p.is_favorite).map((p) => p.storage_path);
        const recentPaths = allPosts.slice(0, 6).map((p) => p.storage_path);
        void warmMediaCache([...favPaths, ...recentPaths]);
      } catch (err) {
        if (active && !cached) setError(formatError(err, 'Could not load outfits.'));
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadAll();

    const channel = supabase
      .channel(`ootd-${couple.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'ootd_posts', filter: `couple_id=eq.${couple.id}` },
        async (payload) => {
          const incoming = payload.new as OotdPostRow;
          setPosts((prev) => (prev.some((p) => p.id === incoming.id) ? prev : [incoming, ...prev]));
          const cap = await decryptCaption(incoming);
          if (cap) setCaptions((prev) => ({ ...prev, [incoming.id]: cap }));
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'ootd_posts', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const updated = payload.new as OotdPostRow;
          setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
          setViewingPost((curr) => (curr?.id === updated.id ? updated : curr));
        },
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'ootd_posts', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const id = (payload.old as { id?: string }).id;
          if (!id) return;
          setPosts((prev) => prev.filter((p) => p.id !== id));
          setViewingPost((curr) => (curr?.id === id ? null : curr));
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'ootd_reactions', filter: `couple_id=eq.${couple.id}` },
        async (payload) => {
          const decoded = await decryptReaction(payload.new as OotdReactionRow);
          setReactions((prev) => {
            const list = prev[decoded.row.post_id] ?? [];
            if (list.some((r) => r.row.id === decoded.row.id)) return prev;
            return { ...prev, [decoded.row.post_id]: [...list, decoded] };
          });
        },
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'ootd_reactions', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const id = (payload.old as { id?: string }).id;
          if (!id) return;
          setReactions((prev) => {
            const next: Record<string, DecryptedOotdReaction[]> = {};
            for (const [postId, list] of Object.entries(prev)) {
              next[postId] = list.filter((r) => r.row.id !== id);
            }
            return next;
          });
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase?.removeChannel(channel);
    };
  }, [couple.id, cacheKey, decryptCaption, decryptReaction]);

  // Keep offline metadata cache synced on every local mutation & Realtime update
  useEffect(() => {
    if (!hasHydratedRef.current) return;
    const rawRows = Object.values(reactions).flat().map((item) => item.row);
    writeOfflineCache(cacheKey, { posts, reactions: rawRows });
  }, [cacheKey, posts, reactions]);

  const postsByDate = useMemo(() => {
    const map = new Map<string, OotdPostRow[]>();
    for (const p of posts) {
      const list = map.get(p.local_date) ?? [];
      list.push(p);
      map.set(p.local_date, list);
    }
    return map;
  }, [posts]);

  const selectedPosts = postsByDate.get(selectedDate) ?? [];
  const mySelectedPost = selectedPosts.find((p) => p.user_id === profile.id);
  const partnerSelectedPost = selectedPosts.find((p) => p.user_id !== profile.id);
  const myTodayPost = (postsByDate.get(todayDate) ?? []).find((p) => p.user_id === profile.id);
  const favorites = useMemo(() => posts.filter((p) => p.is_favorite), [posts]);

  const calendarGrid = useMemo(() => buildMonthCalendarGrid(calYear, calMonth), [calYear, calMonth]);
  const isToday = selectedDate === todayDate;

  const shiftMonth = (delta: number) => {
    const d = new Date(calYear, calMonth + delta, 1);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
  };

  const openPicker = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const renderSlot = (post: OotdPostRow | undefined, isMine: boolean) => {
    if (post) {
      const reactCount = (reactions[post.id] ?? []).length;
      return (
        <button
          type="button"
          className="ootd-card"
          onClick={() => setViewingPost(post)}
        >
          <div className="ootd-card-media">
            <DecryptedThumb post={post} aesKey={aesKey} />
            {post.is_favorite && (
              <span className="ootd-star-badge" aria-label="Favorite">
                <Star size={14} fill="currentColor" strokeWidth={2} aria-hidden="true" />
              </span>
            )}
          </div>
          <div className="ootd-card-foot">
            <span>{captions[post.id] ? captions[post.id] : 'Tap to view'}</span>
            {reactCount > 0 && <span className="ootd-react-count">{reactCount}</span>}
          </div>
        </button>
      );
    }

    if (isMine && isToday) {
      return (
        <button type="button" className="ootd-card empty-cta" onClick={openPicker}>
          <Plus size={26} strokeWidth={2.2} aria-hidden="true" />
          <span className="record-cta-label">Post Today&apos;s Fit</span>
        </button>
      );
    }

    return (
      <div className="ootd-card empty-slot">
        <span>No outfit yet</span>
      </div>
    );
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) setPendingFile(picked);
        }}
      />

      <div className="segmented-3" role="tablist" aria-label="OOTD view">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'today'}
          className={`seg-btn ${mode === 'today' ? 'active' : ''}`}
          onClick={() => setMode('today')}
        >
          Today
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'calendar'}
          className={`seg-btn ${mode === 'calendar' ? 'active' : ''}`}
          onClick={() => setMode('calendar')}
        >
          Calendar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'favorites'}
          className={`seg-btn inline-icon ${mode === 'favorites' ? 'active' : ''}`}
          style={{ justifyContent: 'center', gap: 4 }}
          onClick={() => setMode('favorites')}
        >
          <Star size={13} fill={mode === 'favorites' ? 'currentColor' : 'none'} strokeWidth={2.2} aria-hidden="true" />
          <span>({favorites.length})</span>
        </button>
      </div>

      {error && <div className="notice notice-danger">{error}</div>}
      {rewardToast && (
        <Portal>
          <div className="floating-toast" role="status">
            <span>{rewardToast}</span>
            <button
              type="button"
              className="toast-close"
              aria-label="Dismiss"
              onClick={() => setRewardToast(null)}
            >
              <X size={16} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>
        </Portal>
      )}

      {mode === 'today' && (
        <>
          <div className="date-strip">
            <div className="date-nav">
              <button
                type="button"
                className="date-arrow"
                aria-label="Previous day"
                onClick={() => setSelectedDate((d) => shiftLocalDate(d, -1))}
              >
                <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
              </button>
              <span className="date-label">{formatDateHeader(selectedDate, todayDate)}</span>
              <button
                type="button"
                className="date-arrow"
                aria-label="Next day"
                disabled={isToday}
                onClick={() => setSelectedDate((d) => shiftLocalDate(d, 1))}
              >
                <ChevronRight size={20} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              className="record-pill-btn"
              onClick={() => (myTodayPost ? setViewingPost(myTodayPost) : openPicker())}
            >
              {myTodayPost ? 'View mine' : '+ Outfit'}
            </button>
          </div>

          <div className="timeline-header">
            <span>{profile.display_name}</span>
            <span>{partner?.display_name ?? 'Partner'}</span>
          </div>

          {loading ? (
            <div className="card" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
              Loading outfits...
            </div>
          ) : (
            <div className="pair-grid">
              {renderSlot(mySelectedPost, true)}
              {renderSlot(partnerSelectedPost, false)}
            </div>
          )}

          <p className="helper-text" style={{ textAlign: 'center' }}>
            Compressed &amp; encrypted on your phone. Regular outfits leave the server after 30 days; starred favorites stay encrypted forever.
          </p>
        </>
      )}

      {mode === 'calendar' && (
        <section className="card">
          <div className="date-strip">
            <button type="button" className="date-arrow" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
              <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
            </button>
            <strong style={{ fontSize: 16 }}>{formatMonthTitle(calYear, calMonth)}</strong>
            <button type="button" className="date-arrow" aria-label="Next month" onClick={() => shiftMonth(1)}>
              <ChevronRight size={20} strokeWidth={2.2} aria-hidden="true" />
            </button>
          </div>

          <div className="cal-weekdays">
            {WEEKDAYS.map((w, i) => (
              <span key={`${w}-${i}`}>{w}</span>
            ))}
          </div>

          <div className="cal-grid">
            {calendarGrid.map((cell, idx) => {
              if (!cell.dateStr) {
                return <div key={`blank-${idx}`} className="cal-cell blank" />;
              }
              const dayPosts = postsByDate.get(cell.dateStr) ?? [];
              const hasPost = dayPosts.length > 0;
              const hasFav = dayPosts.some((p) => p.is_favorite);
              const isCurrent = cell.dateStr === todayDate;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  className={`cal-cell ${hasPost ? 'has-post' : ''} ${isCurrent ? 'is-today' : ''}`}
                  onClick={() => {
                    setSelectedDate(cell.dateStr!);
                    setMode('today');
                  }}
                >
                  <span>{cell.day}</span>
                  {hasPost && (
                    <span className="cal-dots">
                      {hasFav ? <span className="cal-dot fav" /> : <span className="cal-dot" />}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="helper-text" style={{ textAlign: 'center' }}>
            Tap any day to see your outfits · Gold dot = favorited.
          </p>
        </section>
      )}

      {mode === 'favorites' && (
        favorites.length === 0 ? (
          <section className="card" style={{ textAlign: 'center' }}>
            <h2 className="card-title">No favorites yet</h2>
            <p className="card-desc">
              Tap ★ on any outfit to keep it encrypted past the 30-day cleanup.
            </p>
          </section>
        ) : (
          <div className="pair-grid">
            {favorites.map((post) => (
              <button
                key={post.id}
                type="button"
                className="ootd-card"
                onClick={() => setViewingPost(post)}
              >
                <div className="ootd-card-media">
                  <DecryptedThumb post={post} aesKey={aesKey} />
                  <span className="ootd-star-badge" aria-label="Favorite">
                    <Star size={14} fill="currentColor" strokeWidth={2} aria-hidden="true" />
                  </span>
                </div>
                <div className="ootd-card-foot">
                  <span>{post.local_date}</span>
                  <span>{post.user_id === profile.id ? 'You' : partner?.display_name ?? 'Partner'}</span>
                </div>
              </button>
            ))}
          </div>
        )
      )}

      {pendingFile && (
        <OotdComposerModal
          file={pendingFile}
          coupleId={couple.id}
          userId={profile.id}
          aesKey={aesKey}
          localDate={todayDate}
          onPosted={(newPost) => {
            setPendingFile(null);
            setSelectedDate(todayDate);
            setMode('today');
            setPosts((prev) => (prev.some((p) => p.id === newPost.id) ? prev : [newPost, ...prev]));
            void decryptCaption(newPost).then((text) => {
              if (text) setCaptions((prev) => ({ ...prev, [newPost.id]: text }));
            });
            void awardOotdPosted(couple.id, profile.id, partnerIds, todayDate)
              .then(({ message }) => {
                setRewardToast(message);
                if (/streak|unlocked/i.test(message)) fireCozyConfetti();
                setTimeout(() => setRewardToast(null), 5000);
              })
              .catch(() => {});
            void notifyPartnerActivity('new_ootd');
            if (!myTodayPost) {
              void trackWeeklyStat(couple.id, { ootds: 1 });
            }
          }}
          onClose={() => setPendingFile(null)}
        />
      )}

      {viewingPost && (
        <OotdViewerModal
          post={viewingPost}
          captionText={captions[viewingPost.id] ?? null}
          reactions={reactions[viewingPost.id] ?? []}
          posterName={
            viewingPost.user_id === profile.id
              ? profile.display_name
              : partner?.display_name ?? 'Partner'
          }
          myProfile={profile}
          partnerProfile={partner}
          coupleId={couple.id}
          aesKey={aesKey}
          onFavoriteChanged={(updated) => {
            setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
            setViewingPost(updated);
          }}
          onReactionAdded={async (row) => {
            const decoded = await decryptReaction(row);
            setReactions((prev) => {
              const list = prev[row.post_id] ?? [];
              if (list.some((r) => r.row.id === row.id)) return prev;
              return { ...prev, [row.post_id]: [...list, decoded] };
            });
          }}
          onReactionDeleted={(id) => {
            setReactions((prev) => {
              const next: Record<string, DecryptedOotdReaction[]> = {};
              for (const [pid, list] of Object.entries(prev)) {
                next[pid] = list.filter((r) => r.row.id !== id);
              }
              return next;
            });
          }}
          onDeleted={(id) => {
            setPosts((prev) => prev.filter((p) => p.id !== id));
            setViewingPost(null);
          }}
          onClose={() => setViewingPost(null)}
        />
      )}
    </>
  );
}
