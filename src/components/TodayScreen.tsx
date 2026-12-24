import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Mic, Play, Plus, X } from 'lucide-react';
import { warmMediaCache } from '../lib/clipsApi';
import { fireCozyConfetti } from '../lib/confetti';
import { decryptText, encodeRecoveryCode } from '../lib/crypto';
import {
  computeDailyQuestionState,
  pickDailyQuestion,
} from '../lib/dailyQuestion';
import { fetchDailyQuestionAnswers } from '../lib/dailyQuestionApi';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import { awardClipPosted } from '../lib/petApi';
import { isCurrentlyPaused } from '../lib/promptSchedule';
import { notifyPartnerActivity } from '../lib/pushApi';
import {
  decodeCheckinPayload,
  isCheckinFresh,
  isStatusFresh,
  type CheckinKind,
} from '../lib/pulse';
import { fetchRecentCheckins } from '../lib/pulseApi';
import {
  formatError,
  supabase,
  type ClipReactionRow,
  type ClipRow,
  type Couple,
  type DailyQuestionAnswerRow,
  type PartnerCheckinRow,
  type Profile,
} from '../lib/supabase';
import {
  buildDayHours,
  formatDateHeader,
  formatHourSlot,
  getLocalDateString,
  shiftLocalDate,
  sortClipsChronologically,
} from '../lib/timeline';
import { markRecoverySaved, type StoredCoupleKey } from '../lib/vault';
import { ClipRecorderModal } from './ClipRecorderModal';
import { ClipViewerModal, type DecryptedReaction } from './ClipViewerModal';
import { DailyQuestionSheetModal } from './DailyQuestionSheetModal';
import { DailyQuestionStrip } from './DailyQuestionStrip';
import { DailyVlogPlayerModal } from './DailyVlogPlayerModal';
import { PartnerPulseStrip } from './PartnerPulseStrip';
import { Portal } from './Portal';
import { PulseSheetModal } from './PulseSheetModal';

interface TodayScreenProps {
  profile: Profile;
  partner: Profile | null;
  couple: Couple;
  storedKey: StoredCoupleKey;
  aesKey: CryptoKey;
  onRecoverySaved: () => void;
  onProfileUpdated: () => void;
}

export function TodayScreen({
  profile,
  partner,
  couple,
  storedKey,
  aesKey,
  onRecoverySaved,
  onProfileUpdated,
}: TodayScreenProps) {
  const [todayDate] = useState(() => getLocalDateString());
  const [selectedDate, setSelectedDate] = useState(() => getLocalDateString());
  const [currentHour, setCurrentHour] = useState(() => new Date().getHours());

  const [recoveryCode, setRecoveryCode] = useState('');
  const [copiedRecovery, setCopiedRecovery] = useState(false);

  const [clips, setClips] = useState<ClipRow[]>([]);
  const [captions, setCaptions] = useState<Record<string, string>>({});
  const [reactions, setReactions] = useState<Record<string, DecryptedReaction[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [recordHour, setRecordHour] = useState<number | null>(null);
  const [viewingClip, setViewingClip] = useState<ClipRow | null>(null);
  const [playingDay, setPlayingDay] = useState(false);
  const [pulseOpen, setPulseOpen] = useState(false);
  const [dailyQOpen, setDailyQOpen] = useState(false);
  const [dailyQAnswers, setDailyQAnswers] = useState<DailyQuestionAnswerRow[]>([]);
  const [rewardToast, setRewardToast] = useState<string | null>(null);

  const [myStatus, setMyStatus] = useState<string | null>(null);
  const [partnerStatus, setPartnerStatus] = useState<string | null>(null);
  const [freshPartnerCheckin, setFreshPartnerCheckin] = useState<{
    kind: CheckinKind;
    note?: string;
    createdAt: string;
  } | null>(null);

  const hydratedDateRef = useRef<string | null>(null);
  const partnerIds = useMemo(
    () => [couple.partner_a_id, couple.partner_b_id].filter((id): id is string => Boolean(id)),
    [couple.partner_a_id, couple.partner_b_id],
  );

  // Refresh current hour every minute while app stays open
  useEffect(() => {
    const id = window.setInterval(() => {
      setCurrentHour(new Date().getHours());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    if (!storedKey.recoverySaved) {
      encodeRecoveryCode(storedKey.keyBytes)
        .then((code) => {
          if (active) setRecoveryCode(code);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [storedKey.keyBytes, storedKey.recoverySaved]);

  // Decrypt my & partner cozy status (auto-fades after 12h)
  useEffect(() => {
    let active = true;
    if (profile.status_ciphertext && profile.status_iv && isStatusFresh(profile.status_updated_at)) {
      decryptText(aesKey, { ciphertext: profile.status_ciphertext, iv: profile.status_iv })
        .then((text) => {
          if (active) setMyStatus(text);
        })
        .catch(() => {
          if (active) setMyStatus(null);
        });
    } else {
      setMyStatus(null);
    }
    return () => {
      active = false;
    };
  }, [profile.status_ciphertext, profile.status_iv, profile.status_updated_at, aesKey]);

  useEffect(() => {
    let active = true;
    if (partner?.status_ciphertext && partner.status_iv && isStatusFresh(partner.status_updated_at)) {
      decryptText(aesKey, { ciphertext: partner.status_ciphertext, iv: partner.status_iv })
        .then((text) => {
          if (active) setPartnerStatus(text);
        })
        .catch(() => {
          if (active) setPartnerStatus(null);
        });
    } else {
      setPartnerStatus(null);
    }
    return () => {
      active = false;
    };
  }, [partner?.status_ciphertext, partner?.status_iv, partner?.status_updated_at, aesKey]);

  // Load, cache & live-sync gentle check-ins from partner
  const applyCheckinRows = useCallback(
    async (rows: PartnerCheckinRow[]) => {
      if (!partner) return;
      const latestIncoming = rows.find(
        (r) => r.sender_id === partner.id && isCheckinFresh(r.created_at),
      );
      if (!latestIncoming) {
        setFreshPartnerCheckin(null);
        return;
      }
      try {
        const raw = await decryptText(aesKey, {
          ciphertext: latestIncoming.payload_ciphertext,
          iv: latestIncoming.payload_iv,
        });
        const decoded = decodeCheckinPayload(raw);
        setFreshPartnerCheckin({
          kind: decoded.kind,
          note: decoded.note,
          createdAt: latestIncoming.created_at,
        });
      } catch {
        setFreshPartnerCheckin(null);
      }
    },
    [partner, aesKey],
  );

  const refreshCheckins = useCallback(async () => {
    if (!supabase || !partner) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const cacheKey = `checkins:${couple.id}`;
    try {
      const rows = await fetchRecentCheckins(couple.id);
      writeOfflineCache(cacheKey, rows);
      await applyCheckinRows(rows);
    } catch {
      // Keep cached state on transient failure
    }
  }, [couple.id, partner, applyCheckinRows]);

  useEffect(() => {
    if (!supabase || !partner) return;
    const cacheKey = `checkins:${couple.id}`;
    const cached = readOfflineCache<PartnerCheckinRow[]>(cacheKey);
    if (cached) void applyCheckinRows(cached);
    void refreshCheckins();

    const channel = supabase
      .channel(`checkins-${couple.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'partner_checkins', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const incoming = payload.new as PartnerCheckinRow;
          const prev = readOfflineCache<PartnerCheckinRow[]>(cacheKey) ?? [];
          const next = [incoming, ...prev.filter((r) => r.id !== incoming.id)].slice(0, 10);
          writeOfflineCache(cacheKey, next);
          if (incoming.sender_id === partner.id) {
            void applyCheckinRows(next);
          }
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [couple.id, partner, applyCheckinRows, refreshCheckins]);

  // Load, cache & live-sync Daily Question answers
  const refreshDailyQuestions = useCallback(async () => {
    if (!supabase) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const cacheKey = `daily_questions:${couple.id}`;
    try {
      const rows = await fetchDailyQuestionAnswers(couple.id);
      setDailyQAnswers(rows);
      writeOfflineCache(cacheKey, rows);
    } catch {
      // Keep cached state on transient failure
    }
  }, [couple.id]);

  useEffect(() => {
    if (!supabase) return;
    const cacheKey = `daily_questions:${couple.id}`;
    const cached = readOfflineCache<DailyQuestionAnswerRow[]>(cacheKey);
    if (cached) setDailyQAnswers(cached);
    void refreshDailyQuestions();

    const upsertRow = (incoming: DailyQuestionAnswerRow) => {
      setDailyQAnswers((prev) => {
        const next = [
          incoming,
          ...prev.filter(
            (r) =>
              r.id !== incoming.id &&
              !(r.question_date === incoming.question_date && r.user_id === incoming.user_id),
          ),
        ];
        writeOfflineCache(cacheKey, next);
        return next;
      });
    };

    const channel = supabase
      .channel(`daily-q-${couple.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'daily_question_answers', filter: `couple_id=eq.${couple.id}` },
        (payload) => upsertRow(payload.new as DailyQuestionAnswerRow),
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'daily_question_answers', filter: `couple_id=eq.${couple.id}` },
        (payload) => upsertRow(payload.new as DailyQuestionAnswerRow),
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [couple.id, refreshDailyQuestions]);

  const decryptCaption = useCallback(
    async (clip: ClipRow): Promise<string | null> => {
      if (!clip.caption_ciphertext || !clip.caption_iv) return null;
      try {
        return await decryptText(aesKey, {
          ciphertext: clip.caption_ciphertext,
          iv: clip.caption_iv,
        });
      } catch {
        return 'Locked';
      }
    },
    [aesKey],
  );

  const decryptReaction = useCallback(
    async (row: ClipReactionRow): Promise<DecryptedReaction> => {
      if (row.kind === 'emoji' && row.emoji_ciphertext && row.emoji_iv) {
        try {
          const emoji = await decryptText(aesKey, {
            ciphertext: row.emoji_ciphertext,
            iv: row.emoji_iv,
          });
          return { row, emoji };
        } catch {
          return { row, emoji: '🔒' };
        }
      }
      return { row };
    },
    [aesKey],
  );

  const fetchDay = useCallback(
    async (dateStr: string) => {
      if (!supabase) return;
      const cacheKey = `clips:${couple.id}:${dateStr}`;
      hydratedDateRef.current = null;
      const cached = readOfflineCache<{ clips: ClipRow[]; reactions: ClipReactionRow[] }>(cacheKey);

      const hydrateRows = async (dayClips: ClipRow[], rawReactions: ClipReactionRow[]) => {
        hydratedDateRef.current = dateStr;
        setClips(dayClips);
        const captionEntries = await Promise.all(
          dayClips.map(async (c) => [c.id, await decryptCaption(c)] as const),
        );
        const nextCaptions: Record<string, string> = {};
        for (const [id, text] of captionEntries) {
          if (text) nextCaptions[id] = text;
        }
        setCaptions(nextCaptions);

        const decoded = await Promise.all(rawReactions.map((r) => decryptReaction(r)));
        const grouped: Record<string, DecryptedReaction[]> = {};
        for (const item of decoded) {
          if (!grouped[item.row.clip_id]) grouped[item.row.clip_id] = [];
          grouped[item.row.clip_id].push(item);
        }
        setReactions(grouped);
      };

      if (cached) {
        const cachedClips = cached.clips ?? [];
        await hydrateRows(cachedClips, cached.reactions ?? []);
        setLoading(false);
        if (cachedClips.length > 0 && (typeof navigator === 'undefined' || navigator.onLine)) {
          void warmMediaCache(cachedClips.map((c) => c.storage_path));
        }
      } else {
        setLoading(true);
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setLoading(false);
        return;
      }

      setError(null);
      try {
        const { data: clipData, error: clipErr } = await supabase
          .from('clips')
          .select('*')
          .eq('couple_id', couple.id)
          .eq('local_date', dateStr)
          .order('recorded_at', { ascending: false });
        if (clipErr) throw clipErr;

        const dayClips = (clipData ?? []) as ClipRow[];
        let rawReactions: ClipReactionRow[] = [];

        if (dayClips.length > 0) {
          const ids = dayClips.map((c) => c.id);
          const { data: reactData, error: reactErr } = await supabase
            .from('clip_reactions')
            .select('*')
            .in('clip_id', ids)
            .order('created_at', { ascending: true });
          if (reactErr) throw reactErr;
          rawReactions = (reactData ?? []) as ClipReactionRow[];
        }

        await hydrateRows(dayClips, rawReactions);
        writeOfflineCache(cacheKey, { clips: dayClips, reactions: rawReactions });
        if (dayClips.length > 0) {
          void warmMediaCache(dayClips.map((c) => c.storage_path));
        }
      } catch (err) {
        if (!cached) {
          setError(formatError(err, 'Could not load clips for this day.'));
        }
      } finally {
        setLoading(false);
      }
    },
    [couple.id, todayDate, decryptCaption, decryptReaction],
  );

  useEffect(() => {
    void fetchDay(selectedDate);
  }, [selectedDate, fetchDay]);

  // Keep offline metadata cache synced on local mutations & Realtime updates
  useEffect(() => {
    if (hydratedDateRef.current !== selectedDate) return;
    const rawRows = Object.values(reactions).flat().map((item) => item.row);
    writeOfflineCache(`clips:${couple.id}:${selectedDate}`, { clips, reactions: rawRows });
  }, [couple.id, selectedDate, clips, reactions]);

  // Re-fetch when returning to the app on iPhone (WebSockets pause while backgrounded)
  useEffect(() => {
    let lastResumeMs = 0;
    const handleResume = () => {
      if (document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const now = Date.now();
      if (now - lastResumeMs < 3000) return;
      lastResumeMs = now;
      void fetchDay(selectedDate);
      void refreshCheckins();
      void refreshDailyQuestions();
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);
    window.addEventListener('online', handleResume);
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('online', handleResume);
    };
  }, [selectedDate, fetchDay, refreshCheckins, refreshDailyQuestions]);

  // Realtime sync for partner clips & reactions
  useEffect(() => {
    if (!supabase) return;

    const channel = supabase
      .channel(`today-${couple.id}-${selectedDate}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'clips',
          filter: `couple_id=eq.${couple.id}`,
        },
        async (payload) => {
          const incoming = payload.new as ClipRow;
          if (incoming.local_date !== selectedDate) return;
          setClips((prev) => (prev.some((c) => c.id === incoming.id) ? prev : [incoming, ...prev]));
          const text = await decryptCaption(incoming);
          if (text) {
            setCaptions((prev) => ({ ...prev, [incoming.id]: text }));
          }
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'clips',
          filter: `couple_id=eq.${couple.id}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string }).id;
          if (!deletedId) return;
          setClips((prev) => prev.filter((c) => c.id !== deletedId));
          setViewingClip((curr) => (curr?.id === deletedId ? null : curr));
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'clip_reactions',
          filter: `couple_id=eq.${couple.id}`,
        },
        async (payload) => {
          const incoming = payload.new as ClipReactionRow;
          const decoded = await decryptReaction(incoming);
          setReactions((prev) => {
            const list = prev[incoming.clip_id] ?? [];
            if (list.some((r) => r.row.id === incoming.id)) return prev;
            return { ...prev, [incoming.clip_id]: [...list, decoded] };
          });
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'clip_reactions',
          filter: `couple_id=eq.${couple.id}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string }).id;
          if (!deletedId) return;
          setReactions((prev) => {
            const next: Record<string, DecryptedReaction[]> = {};
            for (const [clipId, list] of Object.entries(prev)) {
              next[clipId] = list.filter((item) => item.row.id !== deletedId);
            }
            return next;
          });
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [couple.id, selectedDate, decryptCaption, decryptReaction]);

  const hours = useMemo(() => {
    const postedHours = clips.map((c) => c.hour_slot);
    const wake = profile.wake_hour ?? 8;
    const sleep = profile.sleep_hour ?? 22;
    const normalRange = wake <= sleep;
    return buildDayHours({
      selectedDate,
      todayDate,
      currentHour,
      postedHours,
      defaultStart: normalRange ? wake : 0,
      defaultEnd: normalRange ? sleep : 23,
    });
  }, [clips, selectedDate, todayDate, currentHour, profile.wake_hour, profile.sleep_hour]);

  const chronologicalClips = useMemo(() => sortClipsChronologically(clips), [clips]);
  const todayPrompt = useMemo(() => pickDailyQuestion(todayDate, couple.id), [todayDate, couple.id]);
  const todayDailyQState = useMemo(() => {
    const mine = dailyQAnswers.some((r) => r.question_date === todayDate && r.user_id === profile.id);
    const theirs = dailyQAnswers.some((r) => r.question_date === todayDate && r.user_id !== profile.id);
    return computeDailyQuestionState({ myAnswer: mine, partnerAnswer: theirs }).state;
  }, [dailyQAnswers, todayDate, profile.id]);

  const promptsPaused = isCurrentlyPaused({
    prompts_paused: profile.prompts_paused ?? false,
    prompts_paused_until: profile.prompts_paused_until ?? null,
  });

  const handleResumePrompts = async () => {
    if (!supabase) return;
    const { error: updErr } = await supabase
      .from('profiles')
      .update({ prompts_paused: false, prompts_paused_until: null })
      .eq('id', profile.id);
    if (!updErr) onProfileUpdated();
  };

  const clipsByHour = useMemo(() => {
    const map = new Map<number, { mine?: ClipRow; partner?: ClipRow }>();
    for (const clip of clips) {
      const entry = map.get(clip.hour_slot) ?? {};
      if (clip.user_id === profile.id) {
        entry.mine = clip;
      } else {
        entry.partner = clip;
      }
      map.set(clip.hour_slot, entry);
    }
    return map;
  }, [clips, profile.id]);

  const myCurrentClip = clipsByHour.get(currentHour)?.mine;
  const isToday = selectedDate === todayDate;

  const handleCopyRecovery = async () => {
    if (!recoveryCode) return;
    try {
      await navigator.clipboard.writeText(recoveryCode);
      setCopiedRecovery(true);
      setTimeout(() => setCopiedRecovery(false), 2000);
    } catch {
      window.prompt('Copy your recovery code:', recoveryCode);
    }
  };

  const handleConfirmSaved = async () => {
    await markRecoverySaved(couple.id);
    onRecoverySaved();
  };

  const handleRecordNow = () => {
    if (!isToday) {
      setSelectedDate(todayDate);
    }
    if (myCurrentClip) {
      setViewingClip(myCurrentClip);
      return;
    }
    setRecordHour(currentHour);
  };

  const renderSlotCard = (clip: ClipRow | undefined, isMine: boolean, hour: number) => {
    if (clip) {
      const caption = captions[clip.id];
      const clipReactions = reactions[clip.id] ?? [];
      const emojiList = clipReactions
        .filter((r) => r.row.kind === 'emoji' && r.emoji)
        .slice(0, 3)
        .map((r) => r.emoji)
        .join('');
      const voiceCount = clipReactions.filter((r) => r.row.kind === 'voice').length;
      const dur = (clip.duration_ms / 1000).toFixed(1);
      const timeLabel = new Date(clip.recorded_at).toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      });

      return (
        <button
          type="button"
          className={`clip-tile ${isMine ? 'mine' : 'partner'}`}
          onClick={() => setViewingClip(clip)}
        >
          <div className="clip-tile-top">
            <span className="clip-play-badge" aria-hidden="true">
              <Play size={12} fill="currentColor" strokeWidth={2} />
            </span>
            <span className="clip-dur">{dur}s</span>
          </div>
          <div className="clip-tile-body">
            {caption ? (
              <span className="clip-caption">{caption}</span>
            ) : (
              <span className="clip-caption muted">Tap to watch</span>
            )}
          </div>
          <div className="clip-tile-foot">
            <span>{timeLabel}</span>
            <span className="inline-icon">
              {emojiList}
              {voiceCount > 0 && (
                <span className="inline-icon" style={{ gap: 2 }}>
                  <Mic size={12} strokeWidth={2.2} aria-hidden="true" />
                  {voiceCount}
                </span>
              )}
            </span>
          </div>
        </button>
      );
    }

    if (isMine && isToday && hour === currentHour) {
      return (
        <button
          type="button"
          className="clip-tile record-cta"
          onClick={() => setRecordHour(hour)}
        >
          <Plus size={26} strokeWidth={2.2} aria-hidden="true" />
          <span className="record-cta-label">Record 2–4s</span>
        </button>
      );
    }

    return (
      <div className="clip-tile empty-slot">
        <span>busy or asleep</span>
      </div>
    );
  };

  return (
    <>
      {!storedKey.recoverySaved && recoveryCode && (
        <section className="card" style={{ borderColor: 'var(--recovery-border)', background: 'var(--recovery-bg)' }}>
          <div>
            <h2 className="card-title" style={{ fontSize: 16 }}>Save your recovery code</h2>
            <p className="card-desc">
              Store this in Apple Passwords — if you ever switch phones or iOS clears data, this unlocks your encrypted clips.
            </p>
          </div>
          <div className="mono-box">{recoveryCode}</div>
          <div className="btn-row">
            <button type="button" className="btn btn-secondary" onClick={() => void handleCopyRecovery()}>
              {copiedRecovery ? 'Copied!' : 'Copy Code'}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void handleConfirmSaved()}>
              I saved it
            </button>
          </div>
        </section>
      )}

      {partner && (
        <PartnerPulseStrip
          myProfile={profile}
          partner={partner}
          partnerStatus={partnerStatus}
          myStatus={myStatus}
          freshPartnerCheckin={freshPartnerCheckin}
          onOpen={() => setPulseOpen(true)}
        />
      )}

      <DailyQuestionStrip
        prompt={todayPrompt}
        state={todayDailyQState}
        onOpen={() => {
          void refreshDailyQuestions();
          setDailyQOpen(true);
        }}
      />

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

        <button type="button" className="record-pill-btn" onClick={handleRecordNow}>
          {myCurrentClip ? 'View mine' : '+ Record'}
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

      {chronologicalClips.length > 0 && (
        <button
          type="button"
          className="play-day-btn"
          onClick={() => setPlayingDay(true)}
        >
          <span className="inline-icon">
            <Play size={15} fill="currentColor" aria-hidden="true" />
            <span>Play Day Vlog</span>
          </span>
          <span className="play-day-count">
            {chronologicalClips.length} {chronologicalClips.length === 1 ? 'clip' : 'clips'}
          </span>
        </button>
      )}

      {promptsPaused && (
        <div className="pause-banner">
          <span>Prompts are paused</span>
          <button type="button" className="link-btn" onClick={() => void handleResumePrompts()}>
            Resume
          </button>
        </div>
      )}

      <div className="timeline-header">
        <span>{profile.display_name}</span>
        <span>{partner?.display_name ?? 'Partner'}</span>
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px 16px' }}>
          Loading moments...
        </div>
      ) : (
        <div className="timeline-list">
          {hours.map((hour) => {
            const pair = clipsByHour.get(hour);
            return (
              <div key={hour} className="timeline-row">
                <div className="hour-divider">
                  <span className="hour-pill">{formatHourSlot(hour)}</span>
                </div>
                <div className="pair-grid">
                  {renderSlotCard(pair?.mine, true, hour)}
                  {renderSlotCard(pair?.partner, false, hour)}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {recordHour !== null && (
        <ClipRecorderModal
          coupleId={couple.id}
          userId={profile.id}
          aesKey={aesKey}
          localDate={todayDate}
          hourSlot={recordHour}
          onUploaded={(newClip) => {
            setRecordHour(null);
            setClips((prev) => (prev.some((c) => c.id === newClip.id) ? prev : [newClip, ...prev]));
            void decryptCaption(newClip).then((text) => {
              if (text) setCaptions((prev) => ({ ...prev, [newClip.id]: text }));
            });
            void awardClipPosted(couple.id, profile.id, partnerIds, todayDate, newClip.hour_slot)
              .then(({ message }) => {
                setRewardToast(message);
                if (/streak|unlocked/i.test(message)) fireCozyConfetti();
                setTimeout(() => setRewardToast(null), 5000);
              })
              .catch(() => {});
            void notifyPartnerActivity('new_clip');
          }}
          onClose={() => setRecordHour(null)}
        />
      )}

      {viewingClip && (
        <ClipViewerModal
          clip={viewingClip}
          captionText={captions[viewingClip.id] ?? null}
          reactions={reactions[viewingClip.id] ?? []}
          posterName={
            viewingClip.user_id === profile.id
              ? profile.display_name
              : partner?.display_name ?? 'Partner'
          }
          myProfile={profile}
          partnerProfile={partner}
          coupleId={couple.id}
          aesKey={aesKey}
          onReactionAdded={async (row) => {
            const decoded = await decryptReaction(row);
            setReactions((prev) => {
              const list = prev[row.clip_id] ?? [];
              if (list.some((r) => r.row.id === row.id)) return prev;
              return { ...prev, [row.clip_id]: [...list, decoded] };
            });
          }}
          onReactionDeleted={(reactionId) => {
            setReactions((prev) => {
              const next: Record<string, DecryptedReaction[]> = {};
              for (const [cid, list] of Object.entries(prev)) {
                next[cid] = list.filter((item) => item.row.id !== reactionId);
              }
              return next;
            });
          }}
          onClipDeleted={(clipId) => {
            setClips((prev) => prev.filter((c) => c.id !== clipId));
            setViewingClip(null);
          }}
          onClose={() => setViewingClip(null)}
        />
      )}

      {playingDay && (
        <DailyVlogPlayerModal
          clips={chronologicalClips}
          captions={captions}
          myProfile={profile}
          partnerProfile={partner}
          aesKey={aesKey}
          onClose={() => setPlayingDay(false)}
        />
      )}

      {pulseOpen && partner && (
        <PulseSheetModal
          myProfile={profile}
          partner={partner}
          coupleId={couple.id}
          aesKey={aesKey}
          myStatus={myStatus}
          partnerStatus={partnerStatus}
          freshPartnerCheckin={freshPartnerCheckin}
          onStatusUpdated={() => {
            onProfileUpdated();
          }}
          onCheckinSent={(row) => {
            const prev = readOfflineCache<PartnerCheckinRow[]>(`checkins:${couple.id}`) ?? [];
            writeOfflineCache(`checkins:${couple.id}`, [row, ...prev].slice(0, 10));
          }}
          onClose={() => setPulseOpen(false)}
        />
      )}

      {dailyQOpen && (
        <DailyQuestionSheetModal
          todayDate={todayDate}
          coupleId={couple.id}
          myProfile={profile}
          partnerProfile={partner}
          aesKey={aesKey}
          answers={dailyQAnswers}
          onRefresh={() => void refreshDailyQuestions()}
          onAnswerSaved={(saved) => {
            setDailyQAnswers((prev) => {
              const next = [
                saved,
                ...prev.filter(
                  (r) =>
                    r.id !== saved.id &&
                    !(r.question_date === saved.question_date && r.user_id === saved.user_id),
                ),
              ];
              writeOfflineCache(`daily_questions:${couple.id}`, next);
              return next;
            });
          }}
          onRewardToast={(msg) => {
            setRewardToast(msg);
            setTimeout(() => setRewardToast(null), 5000);
          }}
          onClose={() => setDailyQOpen(false)}
        />
      )}
    </>
  );
}
