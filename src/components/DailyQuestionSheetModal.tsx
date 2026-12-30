import { useEffect, useMemo, useRef, useState } from 'react';
import { Cookie, Heart, Lock, Pencil, Send } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { fireCozyConfetti } from '../lib/confetti';
import { playCozyChime, playCozyHeartbeat } from '../lib/cozyAudio';
import { decryptText } from '../lib/crypto';
import {
  DAILY_ANSWER_REACTIONS,
  computeDailyQuestionState,
  decodeDailyAnswer,
  pickDailyQuestion,
} from '../lib/dailyQuestion';
import { saveDailyQuestionAnswer } from '../lib/dailyQuestionApi';
import { awardDailyQuestionBothAnswered } from '../lib/petApi';
import { formatError, type DailyQuestionAnswerRow, type Profile } from '../lib/supabase';
import { GlidingTabs } from './GlidingTabs';
import { IosSheet } from './IosSheet';
import { ModalHeader } from './ModalHeader';
import { Portal } from './Portal';

interface DailyQuestionSheetModalProps {
  todayDate: string;
  initialDate?: string;
  coupleId: string;
  myProfile: Profile;
  partnerProfile: Profile | null;
  aesKey: CryptoKey;
  answers: DailyQuestionAnswerRow[];
  onRefresh: () => void;
  onAnswerSaved: (row: DailyQuestionAnswerRow) => void;
  onRewardToast: (message: string) => void;
  onClose: () => void;
}

function formatHumanDate(dateStr: string, todayDate: string): string {
  if (dateStr === todayDate) return 'Today';
  const [y, m, d] = dateStr.split('-').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function DailyQuestionSheetModal({
  todayDate,
  initialDate,
  coupleId,
  myProfile,
  partnerProfile,
  aesKey,
  answers,
  onRefresh,
  onAnswerSaved,
  onRewardToast,
  onClose,
}: DailyQuestionSheetModalProps) {
  const [tab, setTab] = useState<'active' | 'journal'>('active');
  const [activeDate, setActiveDate] = useState(initialDate ?? todayDate);
  const prevTodayRef = useRef(todayDate);

  useEffect(() => {
    if (initialDate) {
      setActiveDate(initialDate);
      setTab('active');
    } else if (prevTodayRef.current !== todayDate) {
      setActiveDate((curr) => (curr === prevTodayRef.current ? todayDate : curr));
    }
    prevTodayRef.current = todayDate;
  }, [initialDate, todayDate]);
  const [draftsByDate, setDraftsByDate] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [unsealing, setUnsealing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [decryptedByKey, setDecryptedByKey] = useState<Record<string, string>>({});
  const unsealTimerRef = useRef<number | null>(null);

  const draft = draftsByDate[activeDate] ?? '';
  const setDraft = (value: string) => {
    setDraftsByDate((prev) => ({ ...prev, [activeDate]: value }));
  };

  useEffect(() => {
    return () => {
      if (unsealTimerRef.current !== null) window.clearTimeout(unsealTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const id = window.setTimeout(() => setToastMsg(null), 2200);
    return () => window.clearTimeout(id);
  }, [toastMsg]);

  const cacheKeyFor = (row: DailyQuestionAnswerRow) => `${row.id}:${row.answer_iv}`;
  const partnerName = partnerProfile?.display_name ?? 'Partner';

  const byDate = useMemo(() => {
    const map = new Map<
      string,
      { mine?: DailyQuestionAnswerRow; partner?: DailyQuestionAnswerRow }
    >();
    for (const row of answers) {
      const entry = map.get(row.question_date) ?? {};
      if (row.user_id === myProfile.id) entry.mine = row;
      else entry.partner = row;
      map.set(row.question_date, entry);
    }
    return map;
  }, [answers, myProfile.id]);

  const journalDates = useMemo(
    () => [...byDate.keys()].sort((a, b) => (a < b ? 1 : -1)),
    [byDate],
  );

  // Strict blind-reveal decryption: decrypt partner rows ONLY on dates where I also answered
  useEffect(() => {
    let active = true;
    const toDecrypt: DailyQuestionAnswerRow[] = [];
    for (const pair of byDate.values()) {
      if (pair.mine && !decryptedByKey[cacheKeyFor(pair.mine)]) {
        toDecrypt.push(pair.mine);
      }
      if (pair.mine && pair.partner && !decryptedByKey[cacheKeyFor(pair.partner)]) {
        toDecrypt.push(pair.partner);
      }
    }
    if (toDecrypt.length === 0) return;

    void Promise.all(
      toDecrypt.map(async (row) => {
        const key = cacheKeyFor(row);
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
      setDecryptedByKey((prev) => {
        const next = { ...prev };
        for (const [key, text] of entries) {
          next[key] = text;
        }
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [byDate, aesKey, decryptedByKey]);

  const activePrompt = useMemo(
    () => pickDailyQuestion(activeDate, coupleId),
    [activeDate, coupleId],
  );
  const activePair = byDate.get(activeDate) ?? {};
  const { state, canRevealPartner } = computeDailyQuestionState({
    myAnswer: Boolean(activePair.mine),
    partnerAnswer: Boolean(activePair.partner),
  });

  useEffect(() => {
    onRefresh();
  }, [onRefresh]);

  useEffect(() => {
    if (tab !== 'active' || state !== 'mine_only') return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        onRefresh();
      }
    }, 6000);
    return () => window.clearInterval(id);
  }, [tab, state, onRefresh]);

  const myRaw = activePair.mine ? decryptedByKey[cacheKeyFor(activePair.mine)] : undefined;
  const myDecoded = myRaw !== undefined ? decodeDailyAnswer(myRaw) : undefined;
  const myText = myDecoded?.text;
  const myReactionToPartner = myDecoded?.reaction;
  const partnerRaw =
    canRevealPartner && activePair.partner
      ? decryptedByKey[cacheKeyFor(activePair.partner)]
      : undefined;
  const partnerDecoded = partnerRaw !== undefined ? decodeDailyAnswer(partnerRaw) : undefined;
  const partnerText = partnerDecoded?.text;
  const partnerReactionToMe = partnerDecoded?.reaction;
  const [reactBusy, setReactBusy] = useState(false);

  const handleReactToPartner = async (emoji: string) => {
    if (!activePair.mine || !myText || reactBusy) return;
    const nextReaction = myReactionToPartner === emoji ? null : emoji;
    setReactBusy(true);
    try {
      const saved = await saveDailyQuestionAnswer({
        coupleId,
        userId: myProfile.id,
        questionDate: activeDate,
        answerText: myText,
        partnerReaction: nextReaction,
        silent: true,
        aesKey,
      });
      if (nextReaction) playCozyHeartbeat();
      onAnswerSaved(saved);
    } catch (err) {
      setError(formatError(err, 'Could not save reaction.'));
    } finally {
      setReactBusy(false);
    }
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    setError(null);
    setSaving(true);
    const completingPair = Boolean(activePair.partner) && !activePair.mine;
    const wasEditing = editing;

    try {
      const saved = await saveDailyQuestionAnswer({
        coupleId,
        userId: myProfile.id,
        questionDate: activeDate,
        answerText: draft,
        partnerReaction: myReactionToPartner ?? null,
        aesKey,
      });
      setDecryptedByKey((prev) => ({
        ...prev,
        [cacheKeyFor(saved)]: myReactionToPartner
          ? JSON.stringify({ v: 1, text: draft.trim(), reaction: myReactionToPartner })
          : draft.trim(),
      }));
      onAnswerSaved(saved);
      setEditing(false);

      if (completingPair) {
        setUnsealing(true);
        playCozyChime();
        unsealTimerRef.current = window.setTimeout(() => {
          setUnsealing(false);
          fireCozyConfetti();
        }, 440);
      } else if (wasEditing) {
        setToastMsg('Note updated');
      } else {
        setToastMsg('Note sealed');
      }

      if (completingPair || activePair.partner) {
        void awardDailyQuestionBothAnswered(coupleId, activeDate)
          .then(({ awarded, message }) => {
            if (awarded && message) {
              onRewardToast(message);
              if (!completingPair) {
                fireCozyConfetti();
                playCozyChime();
              }
            }
          })
          .catch(() => {});
      }
    } catch (err) {
      setError(formatError(err, 'Could not save your note.'));
    } finally {
      setSaving(false);
    }
  };

  const showComposer = !activePair.mine || editing;

  return (
    <IosSheet
      ariaLabel="Daily Question"
      onClose={onClose}
      header={
        <ModalHeader
          title="Daily Question"
          subtitle={`${formatHumanDate(activeDate, todayDate)} · Blind reveal`}
          leftLabel="Done"
          leftIcon="close"
          onLeftClick={onClose}
        />
      }
    >
      <GlidingTabs
        layoutId="dq-tabs"
        ariaLabel="Daily Question view"
        value={tab}
        onChange={(next) => {
          if (next === 'active') {
            setActiveDate(todayDate);
            setEditing(false);
          }
          setTab(next);
        }}
        options={[
          { value: 'active', label: 'Today' },
          { value: 'journal', label: `Journal (${journalDates.length})` },
        ]}
      />

      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      {tab === 'active' && (
        <>
          <section className="card dq-prompt-card">
            <div className="card-header">
              <span className="badge badge-soft">{activePrompt.category}</span>
              <span className="badge badge-soft inline-icon" style={{ gap: 4 }}>
                <Cookie size={12} strokeWidth={2.2} aria-hidden="true" />
                <span>+2 snacks together</span>
              </span>
            </div>
            <p className="dq-prompt-text">{activePrompt.text}</p>
          </section>

          <AnimatePresence mode="wait">
            {unsealing ? (
              <motion.div
                key="unsealing"
                className="dq-envelope ready unsealing"
                initial={{ scale: 1, opacity: 1 }}
                animate={{ scale: 1.02, opacity: 0.96 }}
                exit={{ opacity: 0, scale: 0.96, y: -8 }}
                transition={{ duration: 0.22 }}
              >
                <motion.span
                  className="dq-envelope-flap"
                  aria-hidden="true"
                  initial={{ scaleY: 1, opacity: 0.6 }}
                  animate={{ scaleY: -0.75, opacity: 0.2 }}
                  transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                  style={{ transformOrigin: 'top center' }}
                />
                <div className="dq-wax-split" aria-hidden="true">
                  <motion.span
                    className="dq-wax-half left"
                    initial={{ x: 0, rotate: 0, opacity: 1 }}
                    animate={{ x: -24, y: -6, rotate: -26, opacity: 0 }}
                    transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                  />
                  <motion.span
                    className="dq-wax-half right"
                    initial={{ x: 0, rotate: 0, opacity: 1 }}
                    animate={{ x: 24, y: -6, rotate: 26, opacity: 0 }}
                    transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
                <div className="dq-envelope-copy">
                  <strong>Unsealing {partnerName}&apos;s note...</strong>
                </div>
              </motion.div>
            ) : (
              <>
                {state === 'partner_only' && (
                  <motion.div
                    key="ready-envelope"
                    className="dq-envelope ready"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.22 }}
                  >
                    <span className="dq-envelope-flap" aria-hidden="true" />
                    <motion.span
                      className="dq-wax-seal ready"
                      aria-hidden="true"
                      whileTap={{ scale: 0.92 }}
                    >
                      <Heart size={18} fill="currentColor" strokeWidth={2} />
                    </motion.span>
                    <div className="dq-envelope-copy">
                      <strong>{partnerName}&apos;s note is sealed inside</strong>
                      <span>Write yours below to break the wax seal &amp; reveal both notes.</span>
                    </div>
                  </motion.div>
                )}

                {showComposer ? (
                  <motion.form
                    key="composer"
                    className="card"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    onSubmit={(e) => void handleSave(e)}
                  >
                    <label className="field-label">
                      <span className="dq-label-row">
                        <span>Your note</span>
                        {draft.length > 300 && (
                          <span className="dq-char-count">{draft.length} / 400</span>
                        )}
                      </span>
                      <textarea
                        className="textarea-input"
                        style={{ fontFamily: 'var(--font-sans)', minHeight: 112 }}
                        placeholder="Write from the heart..."
                        maxLength={400}
                        value={draft}
                        disabled={saving}
                        onChange={(e) => setDraft(e.target.value)}
                      />
                    </label>
                    <div className="btn-row">
                      <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={saving || !draft.trim()}
                      >
                        <Send size={15} strokeWidth={2.2} aria-hidden="true" />
                        <span>
                          {saving
                            ? 'Sealing...'
                            : state === 'partner_only'
                              ? 'Seal & Reveal'
                              : editing
                                ? 'Save Note'
                                : 'Seal My Note'}
                        </span>
                      </button>
                      {editing && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={saving}
                          onClick={() => setEditing(false)}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    <p className="helper-text dq-privacy-line">
                      <Lock size={11} strokeWidth={2.2} aria-hidden="true" />
                      <span>Private &amp; end-to-end encrypted until both of you reply.</span>
                    </p>
                  </motion.form>
                ) : (
                  <motion.div
                    key="answers"
                    className="dq-answers-stack"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.18 }}
                  >
                    <div className="dq-answer-card mine">
                      <div className="ping-meta">
                        <strong>{myProfile.display_name} (You)</strong>
                        <button
                          type="button"
                          className="link-btn inline-icon"
                          style={{ gap: 4 }}
                          onClick={() => {
                            setDraft(myText ?? '');
                            setEditing(true);
                          }}
                        >
                          <Pencil size={12} strokeWidth={2.2} aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                      </div>
                      <p className="dq-answer-text">{myText ?? 'Opening note...'}</p>
                      {canRevealPartner && partnerReactionToMe && (
                        <span className="reaction-received-pill" aria-label={`${partnerName} reacted ${partnerReactionToMe}`}>
                          <span>{partnerReactionToMe}</span>
                          <span>from {partnerName}</span>
                        </span>
                      )}
                    </div>

                    {canRevealPartner ? (
                      <motion.div
                        className="dq-answer-card partner"
                        initial={{ opacity: 0, y: 16, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ type: 'spring', stiffness: 340, damping: 28 }}
                      >
                        <div className="ping-meta">
                          <strong>{partnerName}</strong>
                        </div>
                        <p className="dq-answer-text">{partnerText ?? 'Opening note...'}</p>
                        {activePair.mine && myText && (
                          <div className="reaction-pill-bar" role="group" aria-label={`React to ${partnerName}'s note`}>
                            {DAILY_ANSWER_REACTIONS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                disabled={reactBusy}
                                className={`reaction-pill-btn ${myReactionToPartner === emoji ? 'active' : ''}`}
                                onClick={() => void handleReactToPartner(emoji)}
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        )}
                      </motion.div>
                    ) : (
                      <div className="dq-envelope waiting">
                        <span className="dq-envelope-flap" aria-hidden="true" />
                        <span className="dq-wax-seal waiting" aria-hidden="true">
                          <Lock size={15} strokeWidth={2.2} />
                        </span>
                        <div className="dq-envelope-copy">
                          <strong>Sealed until {partnerName} replies</strong>
                          <span>It will break open here as soon as they answer.</span>
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}
              </>
            )}
          </AnimatePresence>
        </>
      )}

      {tab === 'journal' && (
        journalDates.length === 0 ? (
          <section className="card" style={{ textAlign: 'center' }}>
            <h3 className="card-title">No entries yet</h3>
            <p className="card-desc">
              Answer today&apos;s question to start building your private couples journal.
            </p>
          </section>
        ) : (
          <div className="dq-journal-list">
            {journalDates.map((dateStr) => {
              const pair = byDate.get(dateStr)!;
              const prompt = pickDailyQuestion(dateStr, coupleId);
              const { state: dState, canRevealPartner: dReveal } = computeDailyQuestionState({
                myAnswer: Boolean(pair.mine),
                partnerAnswer: Boolean(pair.partner),
              });
              const mineDecoded = pair.mine && decryptedByKey[cacheKeyFor(pair.mine)]
                ? decodeDailyAnswer(decryptedByKey[cacheKeyFor(pair.mine)])
                : undefined;
              const mineVal = mineDecoded?.text;
              const partDecoded =
                dReveal && pair.partner && decryptedByKey[cacheKeyFor(pair.partner)]
                  ? decodeDailyAnswer(decryptedByKey[cacheKeyFor(pair.partner)])
                  : undefined;
              const partVal = partDecoded?.text;

              return (
                <article key={dateStr} className="memories-journal-entry">
                  <div className="memories-journal-head">
                    <span className="memories-journal-date">
                      {formatHumanDate(dateStr, todayDate)}
                    </span>
                    <span className="badge badge-soft">{prompt.category}</span>
                  </div>
                  <p className="memories-journal-prompt">{prompt.text}</p>

                  {dState === 'partner_only' ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-full"
                      onClick={() => {
                        setActiveDate(dateStr);
                        setEditing(false);
                        setTab('active');
                      }}
                    >
                      Reply to unseal {partnerName}&apos;s note
                    </button>
                  ) : (
                    <div className="dq-answers-stack">
                      {pair.mine && (
                        <div className="dq-answer-card mine">
                          <span className="dq-answer-who">{myProfile.display_name}</span>
                          <p className="dq-answer-text">{mineVal ?? 'Opening note...'}</p>
                        </div>
                      )}
                      {dReveal && pair.partner ? (
                        <div className="dq-answer-card partner">
                          <span className="dq-answer-who">{partnerName}</span>
                          <p className="dq-answer-text">{partVal ?? 'Opening note...'}</p>
                        </div>
                      ) : (
                        <div className="dq-answer-card sealed">
                          <Lock size={15} strokeWidth={2} aria-hidden="true" />
                          <span>Waiting for {partnerName}</span>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )
      )}

      <Portal>
        <AnimatePresence>
          {toastMsg && (
            <div className="sheet-toast-wrap" role="status" aria-live="polite">
              <motion.div
                className="sheet-toast-pill"
                initial={{ opacity: 0, y: 12, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={{ duration: 0.18 }}
              >
                {toastMsg}
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </Portal>
    </IosSheet>
  );
}
