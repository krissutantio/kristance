import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarDays, Camera, ChevronLeft, ChevronRight, Heart, ImageOff, Plus, Star, X } from 'lucide-react';
import { loadDecryptedMediaBlob, warmMediaCache } from '../lib/clipsApi';
import { fireCozyConfetti } from '../lib/confetti';
import { playCozySparkle, playCozyTap } from '../lib/cozyAudio';
import { decryptText } from '../lib/crypto';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import { awardOotdPosted } from '../lib/petApi';
import { notifyPartnerActivity } from '../lib/pushApi';
import { formatError, supabase, type Couple, type OotdPostRow, type OotdReactionRow, type Profile } from '../lib/supabase';
import {
  formatDateHeader,
  getCoupleSharedDate,
  shiftLocalDate,
} from '../lib/timeline';
import { useLiveCoupleDate, useLiveDeviceTimezone } from '../lib/useLiveTodayDate';
import { useResumeRefresh } from '../lib/useResumeRefresh';
import { DatePickerModal } from './DatePickerModal';
import { OotdComposerModal } from './OotdComposerModal';
import { OotdViewerModal, type DecryptedOotdReaction } from './OotdViewerModal';
import { Portal } from './Portal';
import { PlushieCameo } from './PlushieCameo';
import { trackWeeklyStat } from '../lib/weeklyStatsApi';

interface OotdScreenProps {
  profile: Profile;
  partner: Profile | null;
  couple: Couple;
  aesKey: CryptoKey;
}

type OotdViewMode = 'today' | 'favorites';

function formatOutfitDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function DecryptedThumb({ post, aesKey }: { post: OotdPostRow; aesKey: CryptoKey }) {
  const [url, setUrl] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setFailed(false);
    setLoaded(false);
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
  return (
    <img
      src={url}
      alt="Outfit"
      className={`ootd-thumb-img ${loaded ? 'is-developed' : 'is-developing'}`}
      onLoad={() => setLoaded(true)}
    />
  );
}

export function OotdScreen({ profile, partner, couple, aesKey }: OotdScreenProps) {
  const liveMyTz = useLiveDeviceTimezone();
  const todayDate = useLiveCoupleDate(liveMyTz, partner?.timezone);
  const [selectedDate, setSelectedDate] = useState(() =>
    getCoupleSharedDate(liveMyTz, partner?.timezone),
  );
  const prevCoupleDateRef = useRef(todayDate);

  useEffect(() => {
    if (prevCoupleDateRef.current !== todayDate) {
      setSelectedDate((curr) => (curr === prevCoupleDateRef.current ? todayDate : curr));
      prevCoupleDateRef.current = todayDate;
    }
  }, [todayDate]);
  const prevTodayRef = useRef(todayDate);
  useEffect(() => {
    if (todayDate !== prevTodayRef.current) {
      if (selectedDate === prevTodayRef.current) {
        setSelectedDate(todayDate);
      }
      prevTodayRef.current = todayDate;
    }
  }, [todayDate, selectedDate]);
  const [mode, setMode] = useState<OotdViewMode>('today');
  const [calendarOpen, setCalendarOpen] = useState(false);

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
  const refreshRef = useRef<(() => void) | null>(null);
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

    refreshRef.current = () => {
      void loadAll();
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
      refreshRef.current = null;
      void supabase?.removeChannel(channel);
    };
  }, [couple.id, cacheKey, decryptCaption, decryptReaction]);

  useResumeRefresh(() => {
    refreshRef.current?.();
  });

  // Keep offline metadata cache synced on every local mutation & Realtime update
  useEffect(() => {
    if (!hasHydratedRef.current) return;
    const rawRows = Object.values(reactions).flat().map((item) => item.row);
    writeOfflineCache(cacheKey, { posts, reactions: rawRows });
  }, [cacheKey, posts, reactions]);

  const getPostCoupleDate = useCallback(
    (p: OotdPostRow): string =>
      p.created_at
        ? getCoupleSharedDate(liveMyTz, partner?.timezone, new Date(p.created_at))
        : p.local_date,
    [liveMyTz, partner?.timezone],
  );

  const postsByDate = useMemo(() => {
    const map = new Map<string, OotdPostRow[]>();
    for (const p of posts) {
      const key = getPostCoupleDate(p);
      const list = map.get(key) ?? [];
      list.push(p);
      map.set(key, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    }
    return map;
  }, [posts, getPostCoupleDate]);

  const selectedPosts = postsByDate.get(selectedDate) ?? [];
  const mySelectedPost = selectedPosts.find((p) => p.user_id === profile.id);
  const partnerSelectedPost = selectedPosts.find((p) => p.user_id !== profile.id);
  const myTodayPost = (postsByDate.get(todayDate) ?? []).find((p) => p.user_id === profile.id);
  const favorites = useMemo(() => posts.filter((p) => p.is_favorite), [posts]);
  const ootdActiveDays = useMemo(
    () => new Set(posts.map((p) => getPostCoupleDate(p))),
    [posts, getPostCoupleDate],
  );
  const ootdFavoriteDays = useMemo(
    () => new Set(posts.filter((p) => p.is_favorite).map((p) => getPostCoupleDate(p))),
    [posts, getPostCoupleDate],
  );
  const isToday = selectedDate === todayDate;
  const maxSelectableDate = useMemo(() => {
    let max = todayDate;
    for (const p of posts) {
      const d = getPostCoupleDate(p);
      if (d > max) max = d;
    }
    return max;
  }, [posts, todayDate, getPostCoupleDate]);
  const isAtMaxDate = selectedDate >= maxSelectableDate;
  const myTz = liveMyTz;

  const openPicker = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const renderSlot = (post: OotdPostRow | undefined, isMine: boolean) => {
    if (post) {
      const reactCount = (reactions[post.id] ?? []).length;
      const caption = captions[post.id];
      const tiltClass = isMine ? 'tilt-left' : 'tilt-right';
      return (
        <button
          type="button"
          className={`ootd-card ootd-polaroid ${tiltClass}`}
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
            <span className={caption ? 'ootd-hand-caption' : 'ootd-hand-muted'}>
              {caption || (isMine ? 'My fit' : partner?.display_name ?? 'Partner')}
            </span>
            {reactCount > 0 && (
              <span className="ootd-react-count">
                <Heart size={11} fill="currentColor" strokeWidth={2} aria-hidden="true" />
                <span>{reactCount}</span>
              </span>
            )}
          </div>
        </button>
      );
    }

    if (isMine && isToday) {
      return (
        <button
          type="button"
          className="ootd-card ootd-polaroid empty-cta tilt-left"
          onClick={openPicker}
        >
          <div className="ootd-card-media ootd-empty-window mine">
            <span className="ootd-empty-camera-btn" aria-hidden="true">
              <Camera size={22} strokeWidth={2} />
              <span className="ootd-empty-camera-plus">
                <Plus size={11} strokeWidth={3} />
              </span>
            </span>
          </div>
          <div className="ootd-card-foot">
            <span className="ootd-hand-caption ootd-empty-chin-cta">
              Post today&apos;s fit
            </span>
          </div>
        </button>
      );
    }

    return (
      <div
        className={`ootd-card ootd-polaroid empty-slot ${isMine ? 'tilt-left' : 'tilt-right'}`}
      >
        <div className={`ootd-card-media ootd-empty-window ${isMine ? 'mine' : 'partner'}`}>
          <span className="ootd-empty-window-copy">
            {isToday
              ? `Waiting for ${partner?.display_name ?? 'Partner'}'s fit`
              : 'No fit that day'}
          </span>
        </div>
        <div className="ootd-card-foot">
          <span className="ootd-hand-muted">
            {isMine ? 'My fit' : partner?.display_name ?? 'Partner'}
          </span>
        </div>
      </div>
    );
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="sr-only-file-input"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) setPendingFile(picked);
        }}
      />

      <div className="memories-section-bar">
        <div className="memories-filter-pills" role="group" aria-label="OOTD view">
          <button
            type="button"
            className={`memories-chip ${mode === 'today' ? 'active' : ''}`}
            onClick={() => setMode('today')}
          >
            Daily
          </button>
          <button
            type="button"
            className={`memories-chip ${mode === 'favorites' ? 'active' : ''}`}
            onClick={() => setMode('favorites')}
          >
            <Star
              size={12}
              fill={mode === 'favorites' ? 'currentColor' : 'none'}
              strokeWidth={2.2}
              aria-hidden="true"
            />
            <span>Favorites ({favorites.length})</span>
          </button>
        </div>

        <button
          type="button"
          className="memories-action-btn"
          onClick={() => (myTodayPost ? setViewingPost(myTodayPost) : openPicker())}
        >
          <span>{myTodayPost ? 'View mine' : '+ Outfit'}</span>
        </button>
      </div>

      {error && <div className="notice notice-danger">{error}</div>}
      {rewardToast && (
        <Portal>
          <div className="floating-toast-wrap" role="status" aria-live="polite">
            <div className="floating-toast">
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
          </div>
        </Portal>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={mode}
          className="memories-tab-pane"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -2 }}
          transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
        >
          {mode === 'today' && (
            <>
              <div className="moment-date-bar">
                <div className="moment-date-nav">
                  <button
                    type="button"
                    className="date-arrow"
                    aria-label="Previous day"
                    onClick={() => setSelectedDate((d) => shiftLocalDate(d, -1))}
                  >
                    <ChevronLeft size={19} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="date-label-btn"
                    aria-label="Open outfit calendar"
                    onClick={() => setCalendarOpen(true)}
                  >
                    <CalendarDays size={13} strokeWidth={2.1} aria-hidden="true" />
                    <span className="date-label-text">{formatDateHeader(selectedDate, todayDate)}</span>
                  </button>
                  <button
                    type="button"
                    className="date-arrow"
                    aria-label="Next day"
                    disabled={isAtMaxDate}
                    onClick={() => setSelectedDate((d) => shiftLocalDate(d, 1))}
                  >
                    <ChevronRight size={19} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="timeline-header">
                <span>{profile.display_name}</span>
                <span>{partner?.display_name ?? 'Partner'}</span>
              </div>

              {loading ? (
                <div className="pair-grid" aria-label="Loading outfits">
                  <div className="ootd-card skeleton-card">
                    <div className="map-photo-skeleton" />
                  </div>
                  <div className="ootd-card skeleton-card">
                    <div className="map-photo-skeleton" />
                  </div>
                </div>
              ) : (
                <div className="pair-grid ootd-polaroid-grid">
                  {renderSlot(mySelectedPost, true)}
                  {renderSlot(partnerSelectedPost, false)}
                </div>
              )}

              <div className="ootd-cameo-strip">
                <PlushieCameo
                  coupleId={couple.id}
                  context="ootd"
                  partnerName={partner?.display_name}
                  size={44}
                />
                <p className="helper-text" style={{ margin: 0, textAlign: 'left' }}>
                  Regular fits fade after 30 days — star your favorites to keep them forever.
                </p>
              </div>
            </>
          )}

          {mode === 'favorites' && (
            favorites.length === 0 ? (
              <section className="card" style={{ textAlign: 'center' }}>
                <h2 className="card-title">No favorites yet</h2>
                <p className="card-desc">
                  Tap ★ on any outfit to keep it past the 30-day cleanup.
                </p>
              </section>
            ) : (
              <div className="pair-grid ootd-polaroid-grid">
                {favorites.map((post, idx) => {
                  const caption = captions[post.id];
                  const tiltClass = idx % 2 === 0 ? 'tilt-left' : 'tilt-right';
                  return (
                    <button
                      key={post.id}
                      type="button"
                      className={`ootd-card ootd-polaroid ${tiltClass}`}
                      onClick={() => setViewingPost(post)}
                    >
                      <div className="ootd-card-media">
                        <DecryptedThumb post={post} aesKey={aesKey} />
                        <span className="ootd-star-badge" aria-label="Favorite">
                          <Star size={14} fill="currentColor" strokeWidth={2} aria-hidden="true" />
                        </span>
                      </div>
                      <div className="ootd-card-foot">
                        <span className={caption ? 'ootd-hand-caption' : 'ootd-hand-muted'}>
                          {caption || formatOutfitDate(post.local_date)}
                        </span>
                        <span className="ootd-fav-who">
                          {post.user_id === profile.id ? 'You' : partner?.display_name ?? 'Partner'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )
          )}
        </motion.div>
      </AnimatePresence>

      <AnimatePresence>
        {calendarOpen && (
          <DatePickerModal
            coupleId={couple.id}
            myTz={myTz}
            selectedDate={selectedDate}
            todayDate={todayDate}
            maxDate={maxSelectableDate}
            customActiveDays={ootdActiveDays}
            favoriteDays={ootdFavoriteDays}
            legendText="Outfit posted"
            favoriteLegendText="Favorite"
            onSelectDate={(dateStr) => setSelectedDate(dateStr)}
            onClose={() => setCalendarOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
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
              void awardOotdPosted(couple.id, profile.id, partnerIds, todayDate, [
                liveMyTz,
                partner?.timezone,
              ])
                .then(({ message }) => {
                  setRewardToast(message);
                  playCozySparkle();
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
      </AnimatePresence>

      <AnimatePresence>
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
              if (updated.is_favorite) playCozySparkle();
              else playCozyTap();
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
      </AnimatePresence>
    </>
  );
}
