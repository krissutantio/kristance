import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Film, Layers, Lock, PenTool, Plus, Star, X } from 'lucide-react';
import { fireCozyConfetti } from '../lib/confetti';
import { playCozySparkle } from '../lib/cozyAudio';
import { decryptText } from '../lib/crypto';
import { computeDailyQuestionState, decodeDailyAnswer, pickDailyQuestion } from '../lib/dailyQuestion';
import { fetchDailyQuestionAnswers } from '../lib/dailyQuestionApi';
import { decodeDoodlePayload, getPaperHex, getPaperInfo, type DoodlePayload } from '../lib/doodle';
import { fetchDoodles } from '../lib/doodleApi';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import {
  supabase,
  type Couple,
  type DailyQuestionAnswerRow,
  type DoodleRow,
  type Profile,
} from '../lib/supabase';
import { useLiveCoupleDate, useLiveDeviceTimezone } from '../lib/useLiveTodayDate';
import { trackWeeklyStat } from '../lib/weeklyStatsApi';
import { DailyQuestionSheetModal } from './DailyQuestionSheetModal';
import { DoodleCanvas } from './DoodleCanvas';
import { DoodleSheetModal } from './DoodleSheetModal';
import { GlidingTabs } from './GlidingTabs';
import { KeepsakeReelModal } from './KeepsakeReelModal';
import { MemoryMapPanel } from './MemoryMapPanel';
import { OotdScreen } from './OotdScreen';
import { Portal } from './Portal';

export type MemoriesSubTab = 'map' | 'outfits' | 'doodles' | 'journal';

interface MemoriesScreenProps {
  profile: Profile;
  partner: Profile | null;
  couple: Couple;
  aesKey: CryptoKey;
  initialTab?: MemoriesSubTab;
  onTabChange?: (tab: MemoriesSubTab) => void;
}

function formatJournalDate(dateStr: string, todayDate: string): string {
  if (dateStr === todayDate) return 'Today';
  const [y, m, d] = dateStr.split('-').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function MemoriesScreen({
  profile,
  partner,
  couple,
  aesKey,
  initialTab = 'map',
  onTabChange,
}: MemoriesScreenProps) {
  const [tab, setTab] = useState<MemoriesSubTab>(initialTab);
  const liveMyTz = useLiveDeviceTimezone();
  const sharedDate = useLiveCoupleDate(liveMyTz, partner?.timezone);
  const partnerName = partner?.display_name ?? 'Partner';

  // Sync external navigation jumps (e.g., from Today → "View outfits" / "Doodles")
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Doodles state (shared cache with TodayScreen)
  const [doodles, setDoodles] = useState<DoodleRow[]>(
    () => readOfflineCache<DoodleRow[]>(`doodles:${couple.id}`) ?? [],
  );
  const [decodedDoodles, setDecodedDoodles] = useState<Record<string, DoodlePayload | null>>({});
  const [doodleSheetTab, setDoodleSheetTab] = useState<'draw' | 'board' | null>(null);
  const [activeDoodleId, setActiveDoodleId] = useState<string | null>(null);
  const [doodleFilter, setDoodleFilter] = useState<'all' | 'fav'>('all');

  // Daily Question Journal state (shared cache with TodayScreen)
  const [answers, setAnswers] = useState<DailyQuestionAnswerRow[]>(
    () => readOfflineCache<DailyQuestionAnswerRow[]>(`daily_questions:${couple.id}`) ?? [],
  );
  const [decryptedAnswers, setDecryptedAnswers] = useState<Record<string, string>>({});
  const [dailyQOpen, setDailyQOpen] = useState(false);
  const [dailyQInitialDate, setDailyQInitialDate] = useState<string | undefined>(undefined);
  const [reelOpen, setReelOpen] = useState(false);
  const [rewardToast, setRewardToast] = useState<string | null>(null);

  const refreshDoodles = useCallback(async () => {
    if (!supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    try {
      const rows = await fetchDoodles(couple.id);
      setDoodles(rows);
      writeOfflineCache(`doodles:${couple.id}`, rows);
    } catch {
      // Keep cached doodles
    }
  }, [couple.id]);

  const refreshAnswers = useCallback(async () => {
    if (!supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    try {
      const rows = await fetchDailyQuestionAnswers(couple.id);
      setAnswers(rows);
      writeOfflineCache(`daily_questions:${couple.id}`, rows);
    } catch {
      // Keep cached answers
    }
  }, [couple.id]);

  useEffect(() => {
    if (tab === 'doodles') void refreshDoodles();
    if (tab === 'journal') void refreshAnswers();
  }, [tab, refreshDoodles, refreshAnswers]);

  // Live Realtime updates & resume refresh for Doodles & Daily Q Journal
  useEffect(() => {
    if (!supabase) return;
    const doodleCacheKey = `doodles:${couple.id}`;
    const dqCacheKey = `daily_questions:${couple.id}`;

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (tab === 'doodles') void refreshDoodles();
      if (tab === 'journal') void refreshAnswers();
    };
    const onOnline = () => {
      if (tab === 'doodles') void refreshDoodles();
      if (tab === 'journal') void refreshAnswers();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);

    const channel = supabase
      .channel(`memories-live-${couple.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'doodles', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const incoming = payload.new as DoodleRow;
          setDoodles((prev) => {
            const next = [incoming, ...prev.filter((d) => d.id !== incoming.id)];
            writeOfflineCache(doodleCacheKey, next);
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
            writeOfflineCache(doodleCacheKey, next);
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
            writeOfflineCache(doodleCacheKey, next);
            return next;
          });
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'daily_question_answers', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const id = (payload.old as { id?: string }).id;
            if (!id) return;
            setAnswers((prev) => {
              const next = prev.filter((r) => r.id !== id);
              writeOfflineCache(dqCacheKey, next);
              return next;
            });
            return;
          }
          const incoming = payload.new as DailyQuestionAnswerRow;
          setAnswers((prev) => {
            const next = [
              incoming,
              ...prev.filter(
                (r) =>
                  r.id !== incoming.id &&
                  !(r.question_date === incoming.question_date && r.user_id === incoming.user_id),
              ),
            ];
            writeOfflineCache(dqCacheKey, next);
            return next;
          });
        },
      )
      .subscribe();

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      void supabase?.removeChannel(channel);
    };
  }, [couple.id, tab, refreshDoodles, refreshAnswers]);

  const filteredDoodles = useMemo(
    () => (doodleFilter === 'fav' ? doodles.filter((d) => d.is_favorite) : doodles),
    [doodles, doodleFilter],
  );

  // Decode visible doodle previews (uses filteredDoodles so older starred doodles never stick loading)
  useEffect(() => {
    if (tab !== 'doodles') return;
    let active = true;
    const toDecode = filteredDoodles.filter((d) => !(d.id in decodedDoodles)).slice(0, 12);
    if (toDecode.length === 0) return;

    void Promise.all(
      toDecode.map(async (row) => {
        try {
          const raw = await decryptText(aesKey, {
            ciphertext: row.payload_ciphertext,
            iv: row.payload_iv,
          });
          return [row.id, decodeDoodlePayload(raw)] as const;
        } catch {
          return [row.id, null] as const;
        }
      }),
    ).then((entries) => {
      if (!active) return;
      setDecodedDoodles((prev) => {
        const next = { ...prev };
        for (const [id, payload] of entries) next[id] = payload;
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [tab, filteredDoodles, decodedDoodles, aesKey]);

  const answersByDate = useMemo(() => {
    const map = new Map<
      string,
      { mine?: DailyQuestionAnswerRow; partner?: DailyQuestionAnswerRow }
    >();
    for (const row of answers) {
      const entry = map.get(row.question_date) ?? {};
      if (row.user_id === profile.id) entry.mine = row;
      else entry.partner = row;
      map.set(row.question_date, entry);
    }
    return map;
  }, [answers, profile.id]);

  const journalDates = useMemo(
    () => [...answersByDate.keys()].sort((a, b) => (a < b ? 1 : -1)),
    [answersByDate],
  );

  // Strict blind-reveal decryption: decrypt partner row ONLY when I also answered that date
  useEffect(() => {
    if (tab !== 'journal') return;
    let active = true;
    const toDecrypt: DailyQuestionAnswerRow[] = [];
    for (const pair of answersByDate.values()) {
      const mineKey = pair.mine ? `${pair.mine.id}:${pair.mine.answer_iv}` : null;
      if (pair.mine && mineKey && !decryptedAnswers[mineKey]) {
        toDecrypt.push(pair.mine);
      }
      const partnerKey = pair.partner ? `${pair.partner.id}:${pair.partner.answer_iv}` : null;
      if (pair.mine && pair.partner && partnerKey && !decryptedAnswers[partnerKey]) {
        toDecrypt.push(pair.partner);
      }
    }
    if (toDecrypt.length === 0) return;

    void Promise.all(
      toDecrypt.map(async (row) => {
        const key = `${row.id}:${row.answer_iv}`;
        try {
          const text = await decryptText(aesKey, {
            ciphertext: row.answer_ciphertext,
            iv: row.answer_iv,
          });
          return [key, text] as const;
        } catch {
          return [key, 'Unavailable on this device'] as const;
        }
      }),
    ).then((entries) => {
      if (!active) return;
      setDecryptedAnswers((prev) => {
        const next = { ...prev };
        for (const [key, text] of entries) next[key] = text;
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [tab, answersByDate, decryptedAnswers, aesKey]);

  const handleSelectTab = (next: MemoriesSubTab) => {
    setTab(next);
    onTabChange?.(next);
  };

  return (
    <>
      <GlidingTabs
        layoutId="memories-tabs"
        ariaLabel="Memories views"
        value={tab}
        onChange={handleSelectTab}
        options={[
          { value: 'map', label: 'Map' },
          { value: 'outfits', label: 'Outfits' },
          { value: 'doodles', label: 'Doodles' },
          { value: 'journal', label: 'Journal' },
        ]}
      />

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={tab}
          className="memories-tab-pane"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -2 }}
          transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
        >
          {tab === 'map' && (
            <MemoryMapPanel
              couple={couple}
              profile={profile}
              partner={partner}
              aesKey={aesKey}
            />
          )}

          {tab === 'outfits' && (
            <OotdScreen
              profile={profile}
              partner={partner}
              couple={couple}
              aesKey={aesKey}
            />
          )}

          {tab === 'doodles' && (
            <div className="memories-section">
              <div className="memories-section-bar">
                <div className="memories-filter-pills" role="group" aria-label="Filter doodles">
                  <button
                    type="button"
                    className={`memories-chip ${doodleFilter === 'all' ? 'active' : ''}`}
                    onClick={() => setDoodleFilter('all')}
                  >
                    All ({doodles.length})
                  </button>
                  <button
                    type="button"
                    className={`memories-chip ${doodleFilter === 'fav' ? 'active' : ''}`}
                    onClick={() => setDoodleFilter('fav')}
                  >
                    <Star size={12} strokeWidth={2.2} aria-hidden="true" />
                    <span>Saved</span>
                  </button>
                </div>

                <button
                  type="button"
                  className="memories-action-btn"
                  onClick={() => {
                    setActiveDoodleId(null);
                    setDoodleSheetTab('draw');
                  }}
                >
                  <Plus size={15} strokeWidth={2.4} aria-hidden="true" />
                  <span>Draw</span>
                </button>
              </div>

              {filteredDoodles.length === 0 ? (
                <section className="card memories-empty-card">
                  <PenTool size={22} strokeWidth={1.8} aria-hidden="true" />
                  <h3 className="card-title">
                    {doodleFilter === 'fav' ? 'No starred doodles yet' : 'No doodles yet'}
                  </h3>
                  <p className="card-desc">
                    {doodleFilter === 'fav'
                      ? 'Star your favorite sticky notes to keep them past 30 days.'
                      : 'Sketch a quick note for your partner — it stays tucked here on your board.'}
                  </p>
                  {doodleFilter === 'all' && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        setActiveDoodleId(null);
                        setDoodleSheetTab('draw');
                      }}
                    >
                      Draw a sticky note
                    </button>
                  )}
                </section>
              ) : (
                <>
                  <button
                    type="button"
                    className="memories-stack-cta"
                    onClick={() => {
                      setActiveDoodleId(filteredDoodles[0]?.id ?? null);
                      setDoodleSheetTab('board');
                    }}
                  >
                    <Layers size={16} strokeWidth={2} aria-hidden="true" />
                    <span>Open interactive sticky-note stack</span>
                  </button>

                  <div className="memories-doodle-grid">
                    {filteredDoodles.slice(0, 12).map((row) => {
                      const payload = decodedDoodles[row.id];
                      const paperHex = payload ? getPaperHex(payload.paper) : 'var(--surface-soft)';
                      const isDarkPaper = payload ? getPaperInfo(payload.paper).isDark : false;
                      const authorName = row.author_id === profile.id ? 'You' : partnerName;
                      return (
                        <button
                          key={row.id}
                          type="button"
                          className="memories-doodle-card"
                          style={{ background: paperHex }}
                          onClick={() => {
                            setActiveDoodleId(row.id);
                            setDoodleSheetTab('board');
                          }}
                        >
                          <div className="memories-doodle-art">
                            {payload ? (
                              <DoodleCanvas
                                payload={payload}
                                interactive={false}
                                className="doodle-canvas-el"
                              />
                            ) : (
                              <div className="map-photo-skeleton" />
                            )}
                          </div>
                          <div className={`memories-doodle-foot ${isDarkPaper ? 'is-dark' : ''}`}>
                            <span className="memories-doodle-author">{authorName}</span>
                            {row.is_favorite && (
                              <Star size={11} fill="currentColor" strokeWidth={2} aria-hidden="true" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'journal' && (
            <div className="memories-section">
              <div className="memories-section-bar">
                <span className="memories-section-count">
                  {journalDates.length} {journalDates.length === 1 ? 'entry' : 'entries'}
                </span>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className="memories-chip"
                    onClick={() => setReelOpen(true)}
                  >
                    <Film size={13} strokeWidth={2.2} aria-hidden="true" />
                    <span>Visit Reel</span>
                  </button>
                  <button
                    type="button"
                    className="memories-action-btn"
                    onClick={() => {
                      setDailyQInitialDate(undefined);
                      setDailyQOpen(true);
                    }}
                  >
                    <span>Today&apos;s Q</span>
                  </button>
                </div>
              </div>

              {journalDates.length === 0 ? (
                <section className="card memories-empty-card">
                  <h3 className="card-title">Your private journal starts today</h3>
                  <p className="card-desc">
                    Once both of you answer a Daily Question, your replies unseal and stay saved here.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setDailyQInitialDate(undefined);
                      setDailyQOpen(true);
                    }}
                  >
                    Answer today&apos;s question
                  </button>
                </section>
              ) : (
                <div className="dq-journal-list">
                  {journalDates.map((dateStr) => {
                    const pair = answersByDate.get(dateStr)!;
                    const prompt = pickDailyQuestion(dateStr, couple.id);
                    const { state: dState, canRevealPartner: dReveal } = computeDailyQuestionState({
                      myAnswer: Boolean(pair.mine),
                      partnerAnswer: Boolean(pair.partner),
                    });
                    const mineDecoded =
                      pair.mine && decryptedAnswers[`${pair.mine.id}:${pair.mine.answer_iv}`]
                        ? decodeDailyAnswer(decryptedAnswers[`${pair.mine.id}:${pair.mine.answer_iv}`])
                        : undefined;
                    const mineVal = mineDecoded?.text;
                    const partDecoded =
                      dReveal &&
                      pair.partner &&
                      decryptedAnswers[`${pair.partner.id}:${pair.partner.answer_iv}`]
                        ? decodeDailyAnswer(decryptedAnswers[`${pair.partner.id}:${pair.partner.answer_iv}`])
                        : undefined;
                    const partVal = partDecoded?.text;

                    return (
                      <article key={dateStr} className="memories-journal-entry">
                        <div className="memories-journal-head">
                          <span className="memories-journal-date">
                            {formatJournalDate(dateStr, sharedDate)}
                          </span>
                          <span className="badge badge-soft">{prompt.category}</span>
                        </div>
                        <p className="memories-journal-prompt">{prompt.text}</p>

                        {dState === 'partner_only' ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-full"
                            onClick={() => {
                              setDailyQInitialDate(dateStr);
                              setDailyQOpen(true);
                            }}
                          >
                            Answer to unseal {partnerName}&apos;s note
                          </button>
                        ) : (
                          <div className="dq-answers-stack">
                            {pair.mine && (
                              <div className="dq-answer-card mine">
                                <span className="dq-answer-who">{profile.display_name}</span>
                                <p className="dq-answer-text">{mineVal ?? 'Opening note...'}</p>
                                {dReveal && partDecoded?.reaction && (
                                  <span className="reaction-received-pill">
                                    <span>{partDecoded.reaction}</span>
                                    <span>from {partnerName}</span>
                                  </span>
                                )}
                              </div>
                            )}
                            {dReveal && pair.partner ? (
                              <div className="dq-answer-card partner">
                                <span className="dq-answer-who">{partnerName}</span>
                                <p className="dq-answer-text">{partVal ?? 'Opening note...'}</p>
                                {mineDecoded?.reaction && (
                                  <span className="reaction-received-pill">
                                    <span>{mineDecoded.reaction}</span>
                                    <span>your reaction</span>
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="dq-answer-card sealed">
                                <Lock size={14} strokeWidth={2} aria-hidden="true" />
                                <span>Waiting for {partnerName}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <AnimatePresence>
        {doodleSheetTab !== null && (
          <DoodleSheetModal
            coupleId={couple.id}
            myProfile={profile}
            partnerProfile={partner}
            aesKey={aesKey}
            doodles={doodles}
            initialTab={doodleSheetTab}
            initialDoodleId={activeDoodleId}
            initialFilterFavs={doodleFilter === 'fav'}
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
            onClose={() => setDoodleSheetTab(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {dailyQOpen && (
          <DailyQuestionSheetModal
            todayDate={sharedDate}
            initialDate={dailyQInitialDate}
            coupleId={couple.id}
            myProfile={profile}
            partnerProfile={partner}
            aesKey={aesKey}
            answers={answers}
            onRefresh={() => void refreshAnswers()}
            onAnswerSaved={(saved) => {
              const already = answers.some(
                (r) => r.question_date === saved.question_date && r.user_id === saved.user_id,
              );
              setAnswers((prev) => {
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
              if (!already) {
                void trackWeeklyStat(couple.id, { questions: 1 });
              }
            }}
            onRewardToast={(msg) => {
              setRewardToast(msg);
              playCozySparkle();
              if (/streak|unlocked/i.test(msg)) fireCozyConfetti();
              window.setTimeout(() => {
                setRewardToast((curr) => (curr === msg ? null : curr));
              }, 4800);
            }}
            onClose={() => {
              setDailyQInitialDate(undefined);
              setDailyQOpen(false);
            }}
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
    </>
  );
}
