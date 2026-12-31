import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { PenTool, Plane, Shirt, X } from 'lucide-react';
import { sendEmojiReaction, warmMediaCache } from '../lib/clipsApi';
import { fireCozyConfetti } from '../lib/confetti';
import { playCozyHeartbeat, playCozySparkle } from '../lib/cozyAudio';
import { decryptText, encodeRecoveryCode } from '../lib/crypto';
import { computeDailyQuestionState, pickDailyQuestion } from '../lib/dailyQuestion';
import { fetchDailyQuestionAnswers } from '../lib/dailyQuestionApi';
import { isDoodleFresh } from '../lib/doodle';
import { fetchDoodles } from '../lib/doodleApi';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import { awardClipPosted, awardOotdPosted } from '../lib/petApi';
import { isCurrentlyPaused } from '../lib/promptSchedule';
import type { NudgeKind } from '../lib/presence';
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
  type DoodleRow,
  type OotdPostRow,
  type OotdReactionRow,
  type PartnerCheckinRow,
  type Profile,
} from '../lib/supabase';
import {
  buildSyncedMomentSlots,
  formatDateHeader,
  getCoupleSharedDate,
  getDayUtcBounds,
  getLocalDateString,
  getUtcHourBucket,
  shiftLocalDate,
  sortClipsChronologically,
} from '../lib/timeline';
import { markRecoverySaved, type StoredCoupleKey } from '../lib/vault';
import { useLiveCoupleDate, useLiveTodayDate } from '../lib/useLiveTodayDate';
import { computeCountdownParts } from '../lib/visitOotd';
import { trackWeeklyStat } from '../lib/weeklyStatsApi';
import type { AppTab } from './BottomTabBar';
import { ClipRecorderModal } from './ClipRecorderModal';
import { ClipViewerModal, type DecryptedReaction } from './ClipViewerModal';
import { DailyQuestionSheetModal } from './DailyQuestionSheetModal';
import { DailyQuestionStrip } from './DailyQuestionStrip';
import { DailyVlogPlayerModal } from './DailyVlogPlayerModal';
import { DatePickerModal } from './DatePickerModal';
import { DoodleSheetModal } from './DoodleSheetModal';
import { KeepsakeReelModal } from './KeepsakeReelModal';
import type { MemoriesSubTab } from './MemoriesScreen';
import { MomentDeck } from './MomentDeck';
import { OotdComposerModal } from './OotdComposerModal';
import { PartnerPulseStrip } from './PartnerPulseStrip';
import { Portal } from './Portal';
import { PulseSheetModal } from './PulseSheetModal';

interface TodayScreenProps {
  profile: Profile;
  partner: Profile | null;
  couple: Couple;
  storedKey: StoredCoupleKey;
  aesKey: CryptoKey;
  isActiveTab?: boolean;
  partnerOnline?: boolean;
  partnerTab?: AppTab | null;
  onQuickNudge?: (kind: NudgeKind) => void;
  onOpenTogether?: () => void;
  onRecoverySaved: () => void;
  onProfileUpdated: () => void;
  onOpenMemories?: (tab: MemoriesSubTab) => void;
}

export function TodayScreen({
  profile,
  partner,
  couple,
  storedKey,
  aesKey,
  isActiveTab = true,
  partnerOnline = false,
  partnerTab = null,
  onQuickNudge,
  onOpenTogether,
  onRecoverySaved,
  onProfileUpdated,
  onOpenMemories,
}: TodayScreenProps) {
  const todayDate = useLiveTodayDate();
  const [selectedDate, setSelectedDate] = useState(() => getLocalDateString());
  const prevTodayRef = useRef(todayDate);
  const [currentHour, setCurrentHour] = useState(() => new Date().getHours());
  const [currentUtcBucket, setCurrentUtcBucket] = useState(() =>
    getUtcHourBucket(new Date().toISOString()),
  );

  // Auto-advance selectedDate into the new day when the app wakes past midnight while viewing Today
  useEffect(() => {
    if (todayDate !== prevTodayRef.current) {
      if (selectedDate === prevTodayRef.current) {
        setSelectedDate(todayDate);
      }
      prevTodayRef.current = todayDate;
    }
  }, [todayDate, selectedDate]);
  const [activeSlotIndex, setActiveSlotIndex] = useState(0);
  const jumpToBucketRef = useRef<number | null>(null);
  const didAutoSelectDateRef = useRef<string | null>(null);
  const ootdInputRef = useRef<HTMLInputElement | null>(null);

  const [deviceTz, setDeviceTz] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone?.trim() || '',
  );
  const myTz = useMemo(
    () => deviceTz || profile.timezone || 'UTC',
    [deviceTz, profile.timezone],
  );
  const dayBounds = useMemo(() => getDayUtcBounds(selectedDate, myTz), [selectedDate, myTz]);

  const [recoveryCode, setRecoveryCode] = useState('');
  const [copiedRecovery, setCopiedRecovery] = useState(false);

  const [clips, setClips] = useState<ClipRow[]>([]);
  const [captions, setCaptions] = useState<Record<string, string>>({});
  const [reactions, setReactions] = useState<Record<string, DecryptedReaction[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [recordHour, setRecordHour] = useState<number | null>(null);
  const [viewingClip, setViewingClip] = useState<{
    clip: ClipRow;
    initialPanel?: 'none' | 'reactions' | 'reply';
  } | null>(null);
  const [playingDay, setPlayingDay] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [pulseOpen, setPulseOpen] = useState(false);
  const [dailyQOpen, setDailyQOpen] = useState(false);
  const [dailyQAnswers, setDailyQAnswers] = useState<DailyQuestionAnswerRow[]>([]);
  const [doodleOpen, setDoodleOpen] = useState(false);
  const [reelOpen, setReelOpen] = useState(false);
  const [doodleInitialTab, setDoodleInitialTab] = useState<'draw' | 'board'>('draw');
  const [doodles, setDoodles] = useState<DoodleRow[]>([]);
  const [ootdPosts, setOotdPosts] = useState<OotdPostRow[]>(() => {
    const cached = readOfflineCache<{ posts: OotdPostRow[]; reactions: OotdReactionRow[] }>(
      `ootd:${couple.id}`,
    );
    return cached?.posts ?? [];
  });
  const [pendingOotdFile, setPendingOotdFile] = useState<File | null>(null);

  const [seenDoodleId, setSeenDoodleId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(`kristance_seen_doodle:${couple.id}`);
    } catch {
      return null;
    }
  });
  const [rewardToast, setRewardToast] = useState<string | null>(null);

  const [myStatus, setMyStatus] = useState<string | null>(null);
  const [partnerStatus, setPartnerStatus] = useState<string | null>(null);
  const [ackCheckinId, setAckCheckinId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(`kristance_ack_checkin:${couple.id}`);
    } catch {
      return null;
    }
  });
  const [freshPartnerCheckin, setFreshPartnerCheckin] = useState<{
    id: string;
    kind: CheckinKind;
    note?: string;
    createdAt: string;
  } | null>(null);
  const [myFreshCheckinKind, setMyFreshCheckinKind] = useState<CheckinKind | null>(null);

  const hydratedDateRef = useRef<string | null>(null);
  const partnerIds = useMemo(
    () => [couple.partner_a_id, couple.partner_b_id].filter((id): id is string => Boolean(id)),
    [couple.partner_a_id, couple.partner_b_id],
  );
  const partnerName = partner?.display_name ?? 'Partner';

  // Refresh current hour on interval and immediately when iPhone wakes from suspension
  useEffect(() => {
    const syncClock = () => {
      const now = new Date();
      setCurrentHour(now.getHours());
      setCurrentUtcBucket(getUtcHourBucket(now.toISOString()));
      const liveTz = Intl.DateTimeFormat().resolvedOptions().timeZone?.trim() || '';
      if (liveTz) setDeviceTz((curr) => (curr === liveTz ? curr : liveTz));
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncClock();
    };
    const id = window.setInterval(syncClock, 60_000);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', syncClock);
    window.addEventListener('pageshow', syncClock);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', syncClock);
      window.removeEventListener('pageshow', syncClock);
    };
  }, []);

  // Sync today's OOTD status from shared cache + Supabase Realtime (plus resume refresh)
  const refreshOotds = useCallback(async () => {
    if (!supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    const cacheKey = `ootd:${couple.id}`;
    try {
      const { data, error: fetchErr } = await supabase
        .from('ootd_posts')
        .select('*')
        .eq('couple_id', couple.id)
        .order('created_at', { ascending: false })
        .limit(60);
      if (fetchErr || !data) return;
      const rows = data as OotdPostRow[];
      setOotdPosts(rows);
      const cached = readOfflineCache<{ posts: OotdPostRow[]; reactions: OotdReactionRow[] }>(
        cacheKey,
      );
      writeOfflineCache(cacheKey, {
        posts: rows,
        reactions: cached?.reactions ?? [],
      });
    } catch {
      // Keep cached state on transient failure
    }
  }, [couple.id]);

  useEffect(() => {
    if (!isActiveTab) return;
    const cached = readOfflineCache<{ posts: OotdPostRow[]; reactions: OotdReactionRow[] }>(
      `ootd:${couple.id}`,
    );
    if (cached?.posts) setOotdPosts(cached.posts);
    void refreshOotds();
  }, [isActiveTab, couple.id, refreshOotds]);

  useEffect(() => {
    if (!supabase) return;
    const cacheKey = `ootd:${couple.id}`;
    const upsertOotd = (incoming: OotdPostRow) => {
      setOotdPosts((prev) => {
        const next = [incoming, ...prev.filter((p) => p.id !== incoming.id)];
        const cached = readOfflineCache<{ posts: OotdPostRow[]; reactions: OotdReactionRow[] }>(
          cacheKey,
        );
        writeOfflineCache(cacheKey, { posts: next, reactions: cached?.reactions ?? [] });
        return next;
      });
    };
    const channel = supabase
      .channel(`today-ootd-${couple.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'ootd_posts', filter: `couple_id=eq.${couple.id}` },
        (payload) => upsertOotd(payload.new as OotdPostRow),
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'ootd_posts', filter: `couple_id=eq.${couple.id}` },
        (payload) => upsertOotd(payload.new as OotdPostRow),
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'ootd_posts', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const id = (payload.old as { id?: string }).id;
          if (!id) return;
          setOotdPosts((prev) => {
            const next = prev.filter((p) => p.id !== id);
            const cached = readOfflineCache<{ posts: OotdPostRow[]; reactions: OotdReactionRow[] }>(
              cacheKey,
            );
            writeOfflineCache(cacheKey, { posts: next, reactions: cached?.reactions ?? [] });
            return next;
          });
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [couple.id]);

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

  // Load, cache & live-sync gentle check-ins from both partners
  const applyCheckinRows = useCallback(
    async (rows: PartnerCheckinRow[]) => {
      if (partner) {
        const latestIncoming = rows.find(
          (r) => r.sender_id === partner.id && isCheckinFresh(r.created_at),
        );
        if (!latestIncoming || latestIncoming.id === ackCheckinId) {
          setFreshPartnerCheckin(null);
        } else {
          try {
            const raw = await decryptText(aesKey, {
              ciphertext: latestIncoming.payload_ciphertext,
              iv: latestIncoming.payload_iv,
            });
            const decoded = decodeCheckinPayload(raw);
            setFreshPartnerCheckin({
              id: latestIncoming.id,
              kind: decoded.kind,
              note: decoded.note,
              createdAt: latestIncoming.created_at,
            });
          } catch {
            setFreshPartnerCheckin(null);
          }
        }
      }

      const latestMine = rows.find(
        (r) => r.sender_id === profile.id && isCheckinFresh(r.created_at),
      );
      if (!latestMine) {
        setMyFreshCheckinKind(null);
      } else {
        try {
          const raw = await decryptText(aesKey, {
            ciphertext: latestMine.payload_ciphertext,
            iv: latestMine.payload_iv,
          });
          setMyFreshCheckinKind(decodeCheckinPayload(raw).kind);
        } catch {
          setMyFreshCheckinKind(null);
        }
      }
    },
    [partner, profile.id, ackCheckinId, aesKey],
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
          void applyCheckinRows(next);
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

  // Load, cache & live-sync encrypted Doodle Board
  const refreshDoodles = useCallback(async () => {
    if (!supabase) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const cacheKey = `doodles:${couple.id}`;
    try {
      const rows = await fetchDoodles(couple.id);
      setDoodles(rows);
      writeOfflineCache(cacheKey, rows);
    } catch {
      // Keep cached state on transient failure
    }
  }, [couple.id]);

  useEffect(() => {
    if (!supabase) return;
    const cacheKey = `doodles:${couple.id}`;
    const cached = readOfflineCache<DoodleRow[]>(cacheKey);
    if (cached) setDoodles(cached);
    void refreshDoodles();

    const channel = supabase
      .channel(`doodles-${couple.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'doodles', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const incoming = payload.new as DoodleRow;
          setDoodles((prev) => {
            const next = [incoming, ...prev.filter((d) => d.id !== incoming.id)];
            writeOfflineCache(cacheKey, next);
            return next;
          });
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'doodles', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const updated = payload.new as DoodleRow;
          setDoodles((prev) => {
            const next = prev.map((d) => (d.id === updated.id ? updated : d));
            writeOfflineCache(cacheKey, next);
            return next;
          });
        },
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'doodles', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const id = (payload.old as { id?: string }).id;
          if (!id) return;
          setDoodles((prev) => {
            const next = prev.filter((d) => d.id !== id);
            writeOfflineCache(cacheKey, next);
            return next;
          });
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [couple.id, refreshDoodles]);

  const decryptCaption = useCallback(
    async (clip: ClipRow): Promise<string | null> => {
      if (!clip.caption_ciphertext || !clip.caption_iv) return null;
      try {
        return await decryptText(aesKey, {
          ciphertext: clip.caption_ciphertext,
          iv: clip.caption_iv,
        });
      } catch {
        return 'Unavailable on this phone';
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
      const cacheKey = `clips_v2:${couple.id}:${dateStr}:${myTz}`;
      const bounds = getDayUtcBounds(dateStr, myTz);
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
          .gte('recorded_at', bounds.startIso)
          .lt('recorded_at', bounds.endIso)
          .order('recorded_at', { ascending: true });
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
    [couple.id, myTz, decryptCaption, decryptReaction],
  );

  useEffect(() => {
    didAutoSelectDateRef.current = null;
    setActiveSlotIndex(0);
    void fetchDay(selectedDate);
  }, [selectedDate, fetchDay]);

  useEffect(() => {
    if (hydratedDateRef.current !== selectedDate) return;
    const rawRows = Object.values(reactions).flat().map((item) => item.row);
    writeOfflineCache(`clips_v2:${couple.id}:${selectedDate}:${myTz}`, { clips, reactions: rawRows });
  }, [couple.id, selectedDate, myTz, clips, reactions]);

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
      void refreshDoodles();
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);
    window.addEventListener('online', handleResume);
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('online', handleResume);
    };
  }, [selectedDate, fetchDay, refreshCheckins, refreshDailyQuestions, refreshDoodles]);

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
          const recordedMs = new Date(incoming.recorded_at).getTime();
          if (recordedMs < dayBounds.startMs || recordedMs >= dayBounds.endMs) return;
          setClips((prev) => (prev.some((c) => c.id === incoming.id) ? prev : [...prev, incoming]));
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
          setViewingClip((curr) => (curr?.clip.id === deletedId ? null : curr));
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
  }, [couple.id, selectedDate, dayBounds.startMs, dayBounds.endMs, decryptCaption, decryptReaction]);

  const isToday = selectedDate === todayDate;

  const momentSlots = useMemo(
    () =>
      buildSyncedMomentSlots({
        clips,
        myUserId: profile.id,
        includeCurrentBucket: isToday ? currentUtcBucket : undefined,
      }),
    [clips, profile.id, isToday, currentUtcBucket],
  );

  useEffect(() => {
    if (jumpToBucketRef.current !== null) {
      const targetIdx = momentSlots.findIndex((s) => s.utcHourBucket === jumpToBucketRef.current);
      if (targetIdx >= 0) {
        didAutoSelectDateRef.current = selectedDate;
        setActiveSlotIndex(targetIdx);
        jumpToBucketRef.current = null;
        return;
      }
    }
    if (
      !loading &&
      hydratedDateRef.current === selectedDate &&
      didAutoSelectDateRef.current !== selectedDate &&
      momentSlots.length > 0
    ) {
      didAutoSelectDateRef.current = selectedDate;
      setActiveSlotIndex(momentSlots.length - 1);
      return;
    }
    setActiveSlotIndex((curr) =>
      momentSlots.length === 0 ? 0 : Math.max(0, Math.min(curr, momentSlots.length - 1)),
    );
  }, [momentSlots, loading, selectedDate]);

  const chronologicalClips = useMemo(() => sortClipsChronologically(clips), [clips]);
  const sharedDate = useLiveCoupleDate(myTz, partner?.timezone);
  const todayPrompt = useMemo(() => pickDailyQuestion(sharedDate, couple.id), [sharedDate, couple.id]);
  const todayDailyQState = useMemo(() => {
    const mine = dailyQAnswers.some((r) => r.question_date === sharedDate && r.user_id === profile.id);
    const theirs = dailyQAnswers.some((r) => r.question_date === sharedDate && r.user_id !== profile.id);
    return computeDailyQuestionState({ myAnswer: mine, partnerAnswer: theirs }).state;
  }, [dailyQAnswers, sharedDate, profile.id]);

  const myTodayOotd = useMemo(
    () =>
      ootdPosts.find((p) => {
        if (p.user_id !== profile.id) return false;
        const postCoupleDate = p.created_at
          ? getCoupleSharedDate(myTz, partner?.timezone, new Date(p.created_at))
          : p.local_date;
        return postCoupleDate === sharedDate || p.local_date === todayDate;
      }),
    [ootdPosts, todayDate, sharedDate, myTz, partner?.timezone, profile.id],
  );
  // Symmetric couple-day match: fits from anywhere in the world always pair on Today
  const partnerTodayOotd = useMemo(() => {
    const candidates = ootdPosts.filter((p) => {
      if (p.user_id === profile.id) return false;
      const postCoupleDate = p.created_at
        ? getCoupleSharedDate(myTz, partner?.timezone, new Date(p.created_at))
        : p.local_date;
      return postCoupleDate === sharedDate || p.local_date === sharedDate;
    });
    if (candidates.length === 0) return undefined;
    return candidates.sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
  }, [ootdPosts, sharedDate, myTz, partner?.timezone, profile.id]);

  const promptsPaused = isCurrentlyPaused({
    prompts_paused: profile.prompts_paused ?? false,
    prompts_paused_until: profile.prompts_paused_until ?? null,
  });

  const handleResumePrompts = async () => {
    if (!supabase) return;
    setError(null);
    const { error: updErr } = await supabase
      .from('profiles')
      .update({ prompts_paused: false, prompts_paused_until: null })
      .eq('id', profile.id);
    if (updErr) {
      setError(formatError(updErr, 'Could not resume prompts right now.'));
      return;
    }
    onProfileUpdated();
  };

  const myCurrentClip = useMemo(
    () =>
      clips.find(
        (c) => c.user_id === profile.id && getUtcHourBucket(c.recorded_at) === currentUtcBucket,
      ),
    [clips, profile.id, currentUtcBucket],
  );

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
    if (!isToday) setSelectedDate(todayDate);
    if (myCurrentClip) {
      setViewingClip({ clip: myCurrentClip });
      return;
    }
    setRecordHour(currentHour);
  };

  const handleQuickReact = useCallback(
    async (clip: ClipRow, payload: string) => {
      try {
        const created = await sendEmojiReaction({
          clipId: clip.id,
          coupleId: couple.id,
          userId: profile.id,
          aesKey,
          emoji: payload,
        });
        const decoded = await decryptReaction(created);
        setReactions((prev) => {
          const list = prev[created.clip_id] ?? [];
          if (list.some((r) => r.row.id === created.id)) return prev;
          return { ...prev, [created.clip_id]: [...list, decoded] };
        });
        void notifyPartnerActivity('clip_reaction');
        playCozyHeartbeat();
      } catch (err) {
        setError(formatError(err, 'Could not send reaction.'));
      }
    },
    [couple.id, profile.id, aesKey, decryptReaction],
  );

  const handleReactionAdded = useCallback(
    async (row: ClipReactionRow) => {
      const decoded = await decryptReaction(row);
      setReactions((prev) => {
        const list = prev[row.clip_id] ?? [];
        if (list.some((r) => r.row.id === row.id)) return prev;
        return { ...prev, [row.clip_id]: [...list, decoded] };
      });
    },
    [decryptReaction],
  );

  const handleReactionDeleted = useCallback((reactionId: string) => {
    setReactions((prev) => {
      const next: Record<string, DecryptedReaction[]> = {};
      for (const [cid, list] of Object.entries(prev)) {
        next[cid] = list.filter((item) => item.row.id !== reactionId);
      }
      return next;
    });
  }, []);

  const handleClipDeleted = useCallback((clipId: string) => {
    setClips((prev) => prev.filter((c) => c.id !== clipId));
    setViewingClip((curr) => (curr?.clip.id === clipId ? null : curr));
  }, []);

  const markLatestDoodleSeen = useCallback(
    (id: string | undefined) => {
      if (!id) return;
      setSeenDoodleId(id);
      try {
        window.localStorage.setItem(`kristance_seen_doodle:${couple.id}`, id);
      } catch {
        // Ignore storage quota errors
      }
    },
    [couple.id],
  );

  useEffect(() => {
    if (!doodleOpen || !doodles[0]) return;
    if (doodles[0].id !== seenDoodleId) {
      markLatestDoodleSeen(doodles[0].id);
    }
  }, [doodleOpen, doodles, seenDoodleId, markLatestDoodleSeen]);

  const hasFreshPartnerDoodle = Boolean(
    doodles[0] &&
      partner &&
      doodles[0].author_id === partner.id &&
      doodles[0].id !== seenDoodleId &&
      isDoodleFresh(doodles[0].created_at),
  );

  const anyModalOpen = Boolean(
    viewingClip ||
      playingDay ||
      recordHour !== null ||
      pulseOpen ||
      dailyQOpen ||
      doodleOpen ||
      reelOpen ||
      calendarOpen ||
      pendingOotdFile,
  );

  const handleOotdTileClick = () => {
    if (!myTodayOotd) {
      if (ootdInputRef.current) {
        ootdInputRef.current.value = '';
        ootdInputRef.current.click();
      }
      return;
    }
    onOpenMemories?.('outfits');
  };

  const ootdSubtext =
    myTodayOotd && partnerTodayOotd
      ? 'Both posted · View'
      : myTodayOotd
        ? `Waiting for ${partnerName}`
        : partnerTodayOotd
          ? `${partnerName} posted · Add yours`
          : "Snap today's fit";

  return (
    <>
      <input
        ref={ootdInputRef}
        type="file"
        accept="image/*"
        className="sr-only-file-input"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) setPendingOotdFile(picked);
        }}
      />

      {!storedKey.recoverySaved && recoveryCode && (
        <section className="card recovery-callout">
          <div>
            <h2 className="card-title" style={{ fontSize: 17 }}>Save your recovery code</h2>
            <p className="card-desc">
              Store this in Apple Passwords — if you ever switch phones or iOS clears data, this unlocks your encrypted scrapbook.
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

      {/* 1. Full-Width Atmospheric Partner Sky Postcard */}
      {partner && (
        <PartnerPulseStrip
          myProfile={profile}
          partner={partner}
          partnerStatus={partnerStatus}
          myStatus={myStatus}
          freshPartnerCheckin={freshPartnerCheckin}
          partnerOnline={partnerOnline}
          partnerTab={partnerTab}
          onQuickNudge={onQuickNudge}
          onOpen={() => setPulseOpen(true)}
        />
      )}

      {/* Dynamic countdown spotlight when reunion is <= 3 days away */}
      {(() => {
        if (!couple.next_visit_at || !onOpenTogether) return null;
        const cd = computeCountdownParts(couple.next_visit_at);
        if (cd.isPast || cd.days > 3) return null;
        const label = cd.isToday
          ? `Visit day with ${partnerName} is here!`
          : `Only ${cd.days} ${cd.days === 1 ? 'day' : 'days'} until ${partnerName}`;
        return (
          <motion.button
            type="button"
            whileTap={{ scale: 0.985 }}
            className="today-visit-soon-banner"
            onClick={onOpenTogether}
          >
            <Plane size={14} strokeWidth={2.2} aria-hidden="true" />
            <span>{label}</span>
            <span className="today-visit-soon-cta">Boarding Pass →</span>
          </motion.button>
        );
      })()}

      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      {promptsPaused && (
        <div className="pause-banner" role="status">
          <span>Prompts are paused</span>
          <button type="button" className="link-btn" onClick={() => void handleResumePrompts()}>
            Resume
          </button>
        </div>
      )}

      {/* 2. Hero Side-by-Side Portrait Polaroid Spread */}
      <MomentDeck
        coupleId={couple.id}
        slots={momentSlots}
        activeIndex={activeSlotIndex}
        onChangeIndex={setActiveSlotIndex}
        myName={profile.display_name}
        partnerName={partnerName}
        myTz={myTz}
        partnerTz={partner?.timezone}
        myWakeHour={profile.wake_hour ?? 8}
        mySleepHour={profile.sleep_hour ?? 22}
        partnerWakeHour={partner?.wake_hour ?? 8}
        partnerSleepHour={partner?.sleep_hour ?? 22}
        dateLabel={formatDateHeader(selectedDate, todayDate)}
        isToday={isToday}
        onPrevDay={() => setSelectedDate((d) => shiftLocalDate(d, -1))}
        onNextDay={() => setSelectedDate((d) => shiftLocalDate(d, 1))}
        onOpenCalendar={() => setCalendarOpen(true)}
        hasCurrentClip={Boolean(myCurrentClip)}
        loading={loading}
        currentUtcBucket={currentUtcBucket}
        captions={captions}
        reactions={reactions}
        aesKey={aesKey}
        paused={anyModalOpen || !isActiveTab}
        totalClipsCount={chronologicalClips.length}
        onOpenClip={(clip, initialPanel) => setViewingClip({ clip, initialPanel })}
        onQuickReact={handleQuickReact}
        onRecordCurrentHour={handleRecordNow}
        onPlayDayVlog={() => setPlayingDay(true)}
        onOpenKeepsakeReel={() => setReelOpen(true)}
      />

      {/* 3. Daily Keepsakes Shelf (Inline Wax-Seal Envelope + Fit & Doodle Pair) */}
      <section className="today-keepsakes-shelf" aria-label="Daily keepsakes">
        <DailyQuestionStrip
          prompt={todayPrompt}
          state={todayDailyQState}
          partnerName={partnerName}
          onOpen={() => {
            void refreshDailyQuestions();
            setDailyQOpen(true);
          }}
        />

        <div className="today-keepsakes-pair">
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            className={`keepsake-mini-card ootd ${partnerTodayOotd && !myTodayOotd ? 'is-ready' : ''}`}
            onClick={handleOotdTileClick}
          >
            <span className="keepsake-mini-icon" aria-hidden="true">
              <Shirt size={17} strokeWidth={2} />
            </span>
            <span className="keepsake-mini-body">
              <span className="keepsake-mini-title">Today&apos;s Fit</span>
              <span className="keepsake-mini-sub">{ootdSubtext}</span>
            </span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            className={`keepsake-mini-card doodle ${hasFreshPartnerDoodle ? 'is-ready' : ''}`}
            onClick={() => {
              setDoodleInitialTab(hasFreshPartnerDoodle ? 'board' : 'draw');
              if (doodles[0]) markLatestDoodleSeen(doodles[0].id);
              void refreshDoodles();
              setDoodleOpen(true);
            }}
          >
            <span className="keepsake-mini-icon" aria-hidden="true">
              <PenTool size={17} strokeWidth={2} />
            </span>
            <span className="keepsake-mini-body">
              <span className="keepsake-mini-title">Doodle</span>
              <span className="keepsake-mini-sub">
                {hasFreshPartnerDoodle
                  ? `New from ${partnerName}!`
                  : doodles.length > 0
                    ? `${doodles.length} saved · Draw`
                    : 'Leave a note'}
              </span>
            </span>
          </motion.button>
        </div>
      </section>

      <Portal>
        <AnimatePresence>
          {rewardToast && (
            <div className="floating-toast-wrap" role="status" aria-live="polite">
              <motion.div
                className="floating-toast"
                initial={{ opacity: 0, y: -16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2 }}
              >
                <span>{rewardToast}</span>
                <button
                  type="button"
                  className="toast-close"
                  aria-label="Dismiss"
                  onClick={() => setRewardToast(null)}
                >
                  <X size={16} strokeWidth={2.4} aria-hidden="true" />
                </button>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </Portal>

      <AnimatePresence>
        {recordHour !== null && (
          <ClipRecorderModal
            coupleId={couple.id}
            userId={profile.id}
            aesKey={aesKey}
            localDate={recordHour === currentHour ? getLocalDateString() : todayDate}
            hourSlot={recordHour}
            onUploaded={(newClip) => {
              setRecordHour(null);
              jumpToBucketRef.current = getUtcHourBucket(newClip.recorded_at);
              setClips((prev) => {
                const withoutSlot = prev.filter(
                  (c) =>
                    c.id !== newClip.id &&
                    !(
                      c.user_id === newClip.user_id &&
                      c.local_date === newClip.local_date &&
                      c.hour_slot === newClip.hour_slot
                    ),
                );
                return [...withoutSlot, newClip];
              });
              void decryptCaption(newClip).then((text) => {
                if (text) setCaptions((prev) => ({ ...prev, [newClip.id]: text }));
              });
              void awardClipPosted(
                couple.id,
                profile.id,
                partnerIds,
                newClip.local_date,
                newClip.hour_slot,
                [myTz, partner?.timezone],
              )
                .then(({ message }) => {
                  setRewardToast(message);
                  playCozySparkle();
                  if (/streak|unlocked/i.test(message)) fireCozyConfetti();
                  setTimeout(() => setRewardToast(null), 5000);
                })
                .catch(() => {});
              void notifyPartnerActivity('new_clip');
              void trackWeeklyStat(couple.id, { clips: 1 });
            }}
            onClose={() => setRecordHour(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {pendingOotdFile && (
          <OotdComposerModal
            file={pendingOotdFile}
            coupleId={couple.id}
            userId={profile.id}
            aesKey={aesKey}
            localDate={sharedDate}
            onPosted={(post) => {
              setPendingOotdFile(null);
              setOotdPosts((prev) => {
                const next = [post, ...prev.filter((p) => p.id !== post.id)];
                const cached = readOfflineCache<{ posts: OotdPostRow[]; reactions: OotdReactionRow[] }>(
                  `ootd:${couple.id}`,
                );
                writeOfflineCache(`ootd:${couple.id}`, {
                  posts: next,
                  reactions: cached?.reactions ?? [],
                });
                return next;
              });
              void awardOotdPosted(couple.id, profile.id, partnerIds, sharedDate, [
                myTz,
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
              void trackWeeklyStat(couple.id, { ootds: 1 });
            }}
            onClose={() => setPendingOotdFile(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {viewingClip && (
          <ClipViewerModal
            clip={viewingClip.clip}
            captionText={captions[viewingClip.clip.id] ?? null}
            reactions={reactions[viewingClip.clip.id] ?? []}
            posterName={
              viewingClip.clip.user_id === profile.id
                ? profile.display_name
                : partnerName
            }
            myProfile={profile}
            partnerProfile={partner}
            coupleId={couple.id}
            aesKey={aesKey}
            initialPanel={viewingClip.initialPanel}
            onReactionAdded={(row) => void handleReactionAdded(row)}
            onReactionDeleted={handleReactionDeleted}
            onClipDeleted={handleClipDeleted}
            onClose={() => setViewingClip(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {playingDay && (
          <DailyVlogPlayerModal
            clips={chronologicalClips}
            captions={captions}
            reactions={reactions}
            myProfile={profile}
            partnerProfile={partner}
            coupleId={couple.id}
            aesKey={aesKey}
            onReactionAdded={(row) => void handleReactionAdded(row)}
            onReactionDeleted={handleReactionDeleted}
            onClipDeleted={handleClipDeleted}
            onClose={() => setPlayingDay(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {calendarOpen && (
          <DatePickerModal
            coupleId={couple.id}
            myTz={myTz}
            selectedDate={selectedDate}
            todayDate={todayDate}
            onSelectDate={(dateStr) => setSelectedDate(dateStr)}
            onClose={() => setCalendarOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {pulseOpen && partner && (
          <PulseSheetModal
            myProfile={profile}
            partner={partner}
            coupleId={couple.id}
            aesKey={aesKey}
            myStatus={myStatus}
            partnerStatus={partnerStatus}
            freshPartnerCheckin={freshPartnerCheckin}
            myFreshCheckinKind={myFreshCheckinKind}
            onAcknowledgeIncoming={() => {
              if (!freshPartnerCheckin) return;
              setAckCheckinId(freshPartnerCheckin.id);
              setFreshPartnerCheckin(null);
              try {
                window.localStorage.setItem(
                  `kristance_ack_checkin:${couple.id}`,
                  freshPartnerCheckin.id,
                );
              } catch {
                // Ignore storage quota errors
              }
            }}
            onStatusUpdated={() => {
              onProfileUpdated();
            }}
            onCheckinSent={(row, kind) => {
              setMyFreshCheckinKind(kind);
              const prev = readOfflineCache<PartnerCheckinRow[]>(`checkins:${couple.id}`) ?? [];
              writeOfflineCache(`checkins:${couple.id}`, [row, ...prev.filter((r) => r.id !== row.id)].slice(0, 10));
              void trackWeeklyStat(couple.id, { checkins: 1 });
            }}
            onClose={() => setPulseOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {dailyQOpen && (
          <DailyQuestionSheetModal
            todayDate={sharedDate}
            coupleId={couple.id}
            myProfile={profile}
            partnerProfile={partner}
            aesKey={aesKey}
            answers={dailyQAnswers}
            onRefresh={() => void refreshDailyQuestions()}
            onAnswerSaved={(saved) => {
              const alreadyAnswered = dailyQAnswers.some(
                (r) => r.question_date === saved.question_date && r.user_id === saved.user_id,
              );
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
              if (!alreadyAnswered) {
                void trackWeeklyStat(couple.id, { questions: 1 });
              }
            }}
            onRewardToast={(msg) => {
              setRewardToast(msg);
              setTimeout(() => setRewardToast(null), 5000);
            }}
            onClose={() => setDailyQOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {doodleOpen && (
          <DoodleSheetModal
            coupleId={couple.id}
            myProfile={profile}
            partnerProfile={partner}
            aesKey={aesKey}
            doodles={doodles}
            initialTab={doodleInitialTab}
            onRefresh={() => void refreshDoodles()}
            onDoodleSaved={(saved) => {
              setDoodles((prev) => {
                const next = [saved, ...prev.filter((d) => d.id !== saved.id)];
                writeOfflineCache(`doodles:${couple.id}`, next);
                return next;
              });
              void trackWeeklyStat(couple.id, { doodles: 1 });
            }}
            onDoodleUpdated={(updated) => {
              setDoodles((prev) => {
                const next = prev.map((d) => (d.id === updated.id ? updated : d));
                writeOfflineCache(`doodles:${couple.id}`, next);
                return next;
              });
            }}
            onDoodleDeleted={(id) => {
              setDoodles((prev) => {
                const next = prev.filter((d) => d.id !== id);
                writeOfflineCache(`doodles:${couple.id}`, next);
                return next;
              });
            }}
            onClose={() => setDoodleOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {reelOpen && (
          <KeepsakeReelModal
            couple={couple}
            profile={profile}
            partner={partner}
            aesKey={aesKey}
            onClose={() => setReelOpen(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
