import { useEffect, useMemo, useState } from 'react';
import { Cookie, Heart, Lock, Pencil, Send } from 'lucide-react';
import { motion } from 'motion/react';
import { fireCozyConfetti } from '../lib/confetti';
import { playCozyChime } from '../lib/cozyAudio';
import { GlidingTabs } from './GlidingTabs';
import { decryptText } from '../lib/crypto';
import {
  computeDailyQuestionState,
  pickDailyQuestion,
} from '../lib/dailyQuestion';
import { saveDailyQuestionAnswer } from '../lib/dailyQuestionApi';
import { awardDailyQuestionBothAnswered } from '../lib/petApi';
import { formatError, type DailyQuestionAnswerRow, type Profile } from '../lib/supabase';
import { IosSheet } from './IosSheet';
import { ModalHeader } from './ModalHeader';

interface DailyQuestionSheetModalProps {
  todayDate: string;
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

export function DailyQuestionSheetModal({
  todayDate,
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
  const [activeDate, setActiveDate] = useState(todayDate);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [decryptedByKey, setDecryptedByKey] = useState<Record<string, string>>({});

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
  // Keyed by `${id}:${answer_iv}` so edited replies always re-decrypt immediately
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
          return [key, 'Locked'] as const;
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

  // Fresh fetch on open + lightweight poll while waiting for partner's answer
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

  const myText = activePair.mine ? decryptedByKey[cacheKeyFor(activePair.mine)] : undefined;
  const partnerText =
    canRevealPartner && activePair.partner
      ? decryptedByKey[cacheKeyFor(activePair.partner)]
      : undefined;

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    setError(null);
    setSaving(true);
    const completingPair = Boolean(activePair.partner) && !activePair.mine;

    try {
      const saved = await saveDailyQuestionAnswer({
        coupleId,
        userId: myProfile.id,
        questionDate: activeDate,
        answerText: draft,
        aesKey,
      });
      setDecryptedByKey((prev) => ({ ...prev, [cacheKeyFor(saved)]: draft.trim() }));
      onAnswerSaved(saved);
      setEditing(false);

      if (completingPair || activePair.partner) {
        if (completingPair) {
          fireCozyConfetti();
          playCozyChime();
        }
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
      setError(formatError(err, 'Could not save your answer.'));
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
          subtitle={activeDate === todayDate ? 'Today · Blind reveal' : activeDate}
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
            setDraft('');
          }
          setTab(next);
        }}
        options={[
          { value: 'active', label: 'Today' },
          { value: 'journal', label: `Journal (${journalDates.length})` },
        ]}
      />

      {error && <div className="notice notice-danger">{error}</div>}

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

          {state === 'partner_only' && (
            <motion.div
              className="dq-envelope ready"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
            >
              <span className="dq-envelope-flap" aria-hidden="true" />
              <span className="dq-wax-seal ready" aria-hidden="true">
                <Heart size={18} fill="currentColor" strokeWidth={2} />
              </span>
              <div className="dq-envelope-copy">
                <strong>{partnerName}&apos;s answer is sealed inside</strong>
                <span>Write yours below to break the wax seal &amp; reveal both replies.</span>
              </div>
            </motion.div>
          )}

          {showComposer ? (
            <form className="card" onSubmit={(e) => void handleSave(e)}>
              <label className="field-label">
                Your answer (encrypted)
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
                      ? 'Saving...'
                      : state === 'partner_only'
                        ? 'Encrypt & Reveal'
                        : 'Encrypt & Save'}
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
              <p className="helper-text" style={{ textAlign: 'center' }}>
                Answers stay sealed until both of you reply.
              </p>
            </form>
          ) : (
            <div className="dq-answers-stack">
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
                <p className="dq-answer-text">{myText ?? 'Decrypting...'}</p>
              </div>

              {canRevealPartner ? (
                <motion.div
                  className="dq-answer-card partner"
                  initial={{ opacity: 0, y: 12, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                >
                  <div className="ping-meta">
                    <strong>{partnerName}</strong>
                  </div>
                  <p className="dq-answer-text">{partnerText ?? 'Decrypting...'}</p>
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
            </div>
          )}
        </>
      )}

      {tab === 'journal' && (
        journalDates.length === 0 ? (
          <section className="card" style={{ textAlign: 'center' }}>
            <h3 className="card-title" style={{ fontSize: 16 }}>No entries yet</h3>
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
              const mineVal = pair.mine ? decryptedByKey[cacheKeyFor(pair.mine)] : undefined;
              const partVal =
                dReveal && pair.partner ? decryptedByKey[cacheKeyFor(pair.partner)] : undefined;

              return (
                <article key={dateStr} className="card" style={{ gap: 10 }}>
                  <div className="ping-meta">
                    <strong>{dateStr === todayDate ? 'Today' : dateStr}</strong>
                    <span className="badge badge-soft">{prompt.category}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 14.5, fontWeight: 700, lineHeight: 1.35 }}>
                    {prompt.text}
                  </p>

                  {dState === 'partner_only' ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-full"
                      onClick={() => {
                        setActiveDate(dateStr);
                        setDraft('');
                        setEditing(false);
                        setTab('active');
                      }}
                    >
                      Reply to unlock {partnerName}&apos;s answer
                    </button>
                  ) : (
                    <div className="dq-answers-stack">
                      {pair.mine && (
                        <div className="dq-answer-card mine">
                          <span className="dq-answer-who">{myProfile.display_name}</span>
                          <p className="dq-answer-text">{mineVal ?? 'Decrypting...'}</p>
                        </div>
                      )}
                      {dReveal && pair.partner ? (
                        <div className="dq-answer-card partner">
                          <span className="dq-answer-who">{partnerName}</span>
                          <p className="dq-answer-text">{partVal ?? 'Decrypting...'}</p>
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
    </IosSheet>
  );
}
