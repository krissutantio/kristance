import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Heart, Plane, Plus, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { fireCozyConfetti } from '../lib/confetti';
import { playCozyPop } from '../lib/cozyAudio';
import { decryptText } from '../lib/crypto';
import { haversineMiles } from '../lib/memoryMap';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import { formatError, supabase, type Couple, type Profile, type VisitTodoRow } from '../lib/supabase';
import { addVisitTodo, deleteVisitTodo, saveNextVisit, toggleVisitTodo } from '../lib/visitApi';
import {
  computeCountdownParts,
  computeVisitProgress,
  deriveCityCode,
  formatVisitInTimezone,
  toDatetimeLocalValue,
} from '../lib/visitOotd';
import { PlushieCameo } from './PlushieCameo';
import { WatchQueuePanel } from './WatchQueuePanel';
import { GlidingTabs } from './GlidingTabs';

interface VisitScreenProps {
  profile: Profile;
  partner: Profile | null;
  couple: Couple;
  aesKey: CryptoKey;
  onCoupleUpdated: (nextCouple: Couple) => void;
}

interface DecryptedTodo {
  row: VisitTodoRow;
  text: string;
}

export function VisitScreen({
  profile,
  partner,
  couple,
  aesKey,
  onCoupleUpdated,
}: VisitScreenProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [visitTitle, setVisitTitle] = useState<string>('');

  const [editing, setEditing] = useState(false);
  const [dateInput, setDateInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [savingVisit, setSavingVisit] = useState(false);

  const [todos, setTodos] = useState<DecryptedTodo[]>([]);
  const [visitTab, setVisitTab] = useState<'countdown' | 'queue'>('countdown');
  const [todoDraft, setTodoDraft] = useState('');
  const [addingTodo, setAddingTodo] = useState(false);
  const [confirmDeleteTodoId, setConfirmDeleteTodoId] = useState<string | null>(null);
  const [loadingTodos, setLoadingTodos] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const celebratedRef = useRef(false);

  // Tick countdown every 30s
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Decrypt visit title when couple changes
  useEffect(() => {
    let active = true;
    if (couple.visit_title_ciphertext && couple.visit_title_iv) {
      decryptText(aesKey, {
        ciphertext: couple.visit_title_ciphertext,
        iv: couple.visit_title_iv,
      })
        .then((text) => {
          if (active) setVisitTitle(text);
        })
        .catch(() => {
          if (active) setVisitTitle('');
        });
    } else {
      setVisitTitle('');
    }
    return () => {
      active = false;
    };
  }, [couple.visit_title_ciphertext, couple.visit_title_iv, aesKey]);

  const decryptTodoRow = useCallback(
    async (row: VisitTodoRow): Promise<DecryptedTodo> => {
      try {
        const text = await decryptText(aesKey, {
          ciphertext: row.text_ciphertext,
          iv: row.text_iv,
        });
        return { row, text };
      } catch {
        return { row, text: 'Locked item' };
      }
    },
    [aesKey],
  );

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const cacheKey = `visit_todos:${couple.id}`;
    const cached = readOfflineCache<VisitTodoRow[]>(cacheKey);

    const loadTodos = async () => {
      if (cached) {
        const decodedCached = await Promise.all(cached.map(decryptTodoRow));
        if (active) {
          setTodos(decodedCached);
          setLoadingTodos(false);
        }
      } else {
        setLoadingTodos(true);
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (active) setLoadingTodos(false);
        return;
      }

      try {
        const { data, error: fetchErr } = await supabase!
          .from('visit_todos')
          .select('*')
          .eq('couple_id', couple.id)
          .order('created_at', { ascending: false });
        if (!active) return;
        if (fetchErr) {
          if (!cached) setError(formatError(fetchErr, 'Could not load checklist.'));
          return;
        }
        const rows = (data ?? []) as VisitTodoRow[];
        writeOfflineCache(cacheKey, rows);
        const decoded = await Promise.all(rows.map(decryptTodoRow));
        if (active) setTodos(decoded);
      } catch (err) {
        if (active && !cached) setError(formatError(err, 'Could not load checklist.'));
      } finally {
        if (active) setLoadingTodos(false);
      }
    };
    void loadTodos();

    const channel = supabase
      .channel(`visit-todos-${couple.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'visit_todos', filter: `couple_id=eq.${couple.id}` },
        async (payload) => {
          const decoded = await decryptTodoRow(payload.new as VisitTodoRow);
          setTodos((prev) => (prev.some((t) => t.row.id === decoded.row.id) ? prev : [decoded, ...prev]));
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'visit_todos', filter: `couple_id=eq.${couple.id}` },
        async (payload) => {
          const decoded = await decryptTodoRow(payload.new as VisitTodoRow);
          setTodos((prev) => prev.map((t) => (t.row.id === decoded.row.id ? decoded : t)));
        },
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'visit_todos', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const id = (payload.old as { id?: string }).id;
          if (id) setTodos((prev) => prev.filter((t) => t.row.id !== id));
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase?.removeChannel(channel);
    };
  }, [couple.id, decryptTodoRow]);

  const openEditor = () => {
    setError(null);
    if (couple.next_visit_at) {
      setDateInput(toDatetimeLocalValue(couple.next_visit_at));
    } else {
      const next = new Date();
      next.setDate(next.getDate() + 14);
      next.setHours(18, 0, 0, 0);
      setDateInput(toDatetimeLocalValue(next.toISOString()));
    }
    setTitleInput(visitTitle);
    setEditing(true);
  };

  const handleSaveVisit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!dateInput) {
      setError('Pick a date and time for your next visit.');
      return;
    }
    setError(null);
    setSavingVisit(true);
    try {
      const iso = new Date(dateInput).toISOString();
      const updated = await saveNextVisit({
        nextVisitIso: iso,
        title: titleInput,
        aesKey,
      });
      try {
        window.localStorage.setItem(
          `kristance_visit_start:${couple.id}:${updated.next_visit_at ?? iso}`,
          new Date().toISOString(),
        );
      } catch {
        // Ignore storage errors
      }
      onCoupleUpdated(updated);
      setEditing(false);
    } catch (err) {
      setError(formatError(err, 'Could not save visit date.'));
    } finally {
      setSavingVisit(false);
    }
  };

  const handleClearVisit = async () => {
    setError(null);
    setSavingVisit(true);
    try {
      const updated = await saveNextVisit({ nextVisitIso: null, aesKey });
      onCoupleUpdated(updated);
      setEditing(false);
    } catch (err) {
      setError(formatError(err, 'Could not clear visit date.'));
    } finally {
      setSavingVisit(false);
    }
  };

  const handleAddTodo = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = todoDraft.trim();
    if (!text) return;
    setError(null);
    setAddingTodo(true);
    try {
      const row = await addVisitTodo({
        coupleId: couple.id,
        userId: profile.id,
        text,
        aesKey,
      });
      setTodoDraft('');
      const decoded = await decryptTodoRow(row);
      setTodos((prev) => (prev.some((t) => t.row.id === decoded.row.id) ? prev : [decoded, ...prev]));
    } catch (err) {
      setError(formatError(err, 'Could not add checklist item.'));
    } finally {
      setAddingTodo(false);
    }
  };

  const handleToggleTodo = async (item: DecryptedTodo) => {
    setError(null);
    setConfirmDeleteTodoId(null);
    const nextDone = !item.row.is_done;
    playCozyPop();
    try {
      const updated = await toggleVisitTodo({
        todoId: item.row.id,
        isDone: nextDone,
        userId: profile.id,
      });
      setTodos((prev) => prev.map((t) => (t.row.id === updated.id ? { ...t, row: updated } : t)));
    } catch (err) {
      setError(formatError(err, 'Could not update item.'));
    }
  };

  const handleDeleteTodo = async (id: string) => {
    setError(null);
    try {
      await deleteVisitTodo(id);
      setConfirmDeleteTodoId(null);
      setTodos((prev) => prev.filter((t) => t.row.id !== id));
    } catch (err) {
      setError(formatError(err, 'Could not delete item.'));
    }
  };

  const countdown = couple.next_visit_at ? computeCountdownParts(couple.next_visit_at, nowMs) : null;
  const openTodos = todos.filter((t) => !t.row.is_done);
  const doneTodos = todos.filter((t) => t.row.is_done);

  const myCode = deriveCityCode(profile.weather_city, 'YOU');
  const partnerCode = deriveCityCode(partner?.weather_city, 'US');
  const myCityLabel = profile.weather_city?.split(',')[0]?.trim() || profile.display_name;
  const partnerCityLabel =
    partner?.weather_city?.split(',')[0]?.trim() || partner?.display_name || 'Partner';
  const hasBothCoords =
    typeof profile.weather_lat === 'number' &&
    typeof profile.weather_lon === 'number' &&
    typeof partner?.weather_lat === 'number' &&
    typeof partner?.weather_lon === 'number';
  const milesApart = hasBothCoords
    ? Math.round(
        haversineMiles(
          profile.weather_lat!,
          profile.weather_lon!,
          partner!.weather_lat!,
          partner!.weather_lon!,
        ),
      )
    : null;

  let visitStartIso: string | null = null;
  if (couple.next_visit_at) {
    const startKey = `kristance_visit_start:${couple.id}:${couple.next_visit_at}`;
    try {
      visitStartIso = window.localStorage.getItem(startKey);
      if (!visitStartIso) {
        visitStartIso = new Date().toISOString();
        window.localStorage.setItem(startKey, visitStartIso);
      }
    } catch {
      visitStartIso = null;
    }
  }
  const visitProgress = couple.next_visit_at
    ? computeVisitProgress({
        startIso: visitStartIso,
        targetIso: couple.next_visit_at,
        nowMs,
      })
    : 0;
  const planePct = Math.round(Math.max(4, Math.min(96, visitProgress * 100)));

  useEffect(() => {
    if (countdown?.isToday && !celebratedRef.current) {
      celebratedRef.current = true;
      fireCozyConfetti();
    }
  }, [countdown?.isToday]);

  return (
    <>
      <GlidingTabs
        layoutId="together-tabs"
        ariaLabel="Together views"
        value={visitTab}
        onChange={setVisitTab}
        options={[
          { value: 'countdown', label: 'Next Visit' },
          { value: 'queue', label: 'Watch & Listen' },
        ]}
      />

      <AnimatePresence mode="wait">
        <motion.div
          key={visitTab}
          initial={{ opacity: 0.86 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0.86 }}
          transition={{ duration: 0.14 }}
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
      {visitTab === 'queue' ? (
        <WatchQueuePanel
          couple={couple}
          profile={profile}
          partner={partner}
          aesKey={aesKey}
        />
      ) : (
        <>
          {error && (
            <div className="notice notice-danger" role="alert">
              {error}
            </div>
          )}

          <section className="card countdown-card hero-ticket">
        {!couple.next_visit_at && !editing && (
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 className="card-title">Plan your next visit</h2>
            <p className="card-desc">
              No date on the calendar yet — pick a day to count down to together.
            </p>
            <button type="button" className="btn btn-primary btn-full" onClick={openEditor}>
              Set Next Visit
            </button>
          </div>
        )}

        {couple.next_visit_at && countdown && !editing && (
          <>
            <div className="card-header" style={{ alignItems: 'center' }}>
              <div style={{ minWidth: 0 }}>
                <h2 className="card-title">{visitTitle || 'Next Visit Together'}</h2>
                <p className="card-desc">
                  {countdown.isToday
                    ? 'Finally in the same time zone!'
                    : countdown.isPast
                      ? 'Hope your last visit was the best — set the next one anytime!'
                      : 'Counting down the moments'}
                </p>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                <PlushieCameo
                  coupleId={couple.id}
                  context="visit"
                  partnerName={partner?.display_name}
                  visitDays={countdown.isPast ? null : countdown.days}
                  size={44}
                  compact
                />
                <button type="button" className="icon-btn" style={{ minHeight: 44 }} onClick={openEditor}>
                  Edit
                </button>
              </div>
            </div>

            <div className="ticket-route-strip" aria-label={`Route from ${myCityLabel} to ${partnerCityLabel}`}>
              <div className="ticket-endpoint left">
                <span className="ticket-code">{myCode}</span>
                <span className="ticket-city">{myCityLabel}</span>
              </div>

              <div className="ticket-track">
                <div className="ticket-plane-track">
                  <div className="ticket-plane-fill" style={{ width: `${planePct}%` }} />
                  <span
                    className="ticket-plane-icon"
                    style={{ left: `calc(${planePct}% - 8px)` }}
                    aria-hidden="true"
                  >
                    <Plane size={15} strokeWidth={2.1} />
                  </span>
                </div>
                {milesApart !== null && milesApart > 0 && (
                  <span className="ticket-miles">{milesApart.toLocaleString()} mi apart</span>
                )}
              </div>

              <div className="ticket-endpoint right">
                <span className="ticket-code">{partnerCode}</span>
                <span className="ticket-city">{partnerCityLabel}</span>
              </div>
            </div>

            {countdown.isToday ? (
              <div className="countdown-today-hero">
                <span className="countdown-today-heart" aria-hidden="true">
                  <Heart size={20} fill="currentColor" strokeWidth={1.8} />
                </span>
                <span className="countdown-today-title">Today&apos;s the day!</span>
              </div>
            ) : !countdown.isPast ? (
              <div className="countdown-grid">
                <div className="countdown-box">
                  <span className="countdown-num">{countdown.days}</span>
                  <span className="countdown-unit">{countdown.days === 1 ? 'day' : 'days'}</span>
                </div>
                <div className="countdown-box">
                  <span className="countdown-num">{countdown.hours}</span>
                  <span className="countdown-unit">{countdown.hours === 1 ? 'hour' : 'hours'}</span>
                </div>
                <div className="countdown-box">
                  <span className="countdown-num">{countdown.minutes}</span>
                  <span className="countdown-unit">min</span>
                </div>
              </div>
            ) : null}

            <div className="countdown-ticket-divider" aria-hidden="true" />

            <div className="stats-grid">
              <div className="stat-item">
                <div className="stat-label">{profile.display_name}&apos;s time</div>
                <div className="stat-value">
                  {formatVisitInTimezone(couple.next_visit_at, profile.timezone)}
                </div>
              </div>
              <div className="stat-item">
                <div className="stat-label">{partner?.display_name ?? 'Partner'}&apos;s time</div>
                <div className="stat-value">
                  {formatVisitInTimezone(
                    couple.next_visit_at,
                    partner?.timezone || profile.timezone,
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {editing && (
          <form className="form-stack" onSubmit={(e) => void handleSaveVisit(e)}>
            <h2 className="card-title">{couple.next_visit_at ? 'Update Visit' : 'Set Next Visit'}</h2>

            <label className="field-label">
              Trip label (optional)
              <input
                type="text"
                className="text-input-plain"
                placeholder="e.g. Spring Weekend in Seattle"
                maxLength={80}
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
              />
            </label>

            <label className="field-label">
              Date &amp; time (your local time)
              <input
                type="datetime-local"
                className="text-input-plain"
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                required
              />
            </label>

            <div className="btn-row">
              <button type="submit" className="btn btn-primary" disabled={savingVisit}>
                {savingVisit ? 'Saving...' : 'Save Date'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={savingVisit}
                onClick={() => setEditing(false)}
              >
                Cancel
              </button>
            </div>

            {couple.next_visit_at && (
              <button
                type="button"
                className="link-btn danger"
                style={{ alignSelf: 'center' }}
                disabled={savingVisit}
                onClick={() => void handleClearVisit()}
              >
                Clear visit date
              </button>
            )}
          </form>
        )}
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Things to Do Together</h2>
            <p className="card-desc">Shared list for your next visit.</p>
          </div>
          <span className="badge badge-soft">{openTodos.length} left</span>
        </div>

        <form className="todo-add-row" onSubmit={(e) => void handleAddTodo(e)}>
          <input
            type="text"
            className="text-input-plain"
            placeholder="Try that ramen spot..."
            maxLength={140}
            value={todoDraft}
            onChange={(e) => setTodoDraft(e.target.value)}
          />
          <button type="submit" className="record-pill-btn inline-icon" disabled={addingTodo || !todoDraft.trim()}>
            <Plus size={15} strokeWidth={2.4} aria-hidden="true" />
            <span>Add</span>
          </button>
        </form>

        {loadingTodos ? (
          <p className="helper-text" style={{ textAlign: 'center' }}>Loading list...</p>
        ) : todos.length === 0 ? (
          <p className="helper-text" style={{ textAlign: 'center', padding: '6px 0' }}>
            Nothing on the list yet — add your first date idea!
          </p>
        ) : (
          <div className="todo-list">
            <AnimatePresence initial={false}>
              {[...openTodos, ...doneTodos].map((item) => {
                const confirming = confirmDeleteTodoId === item.row.id;
                return (
                  <motion.div
                    key={item.row.id}
                    layout="position"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className={`todo-row ${item.row.is_done ? 'done' : ''}`}
                  >
                    <button
                      type="button"
                      className={`todo-check ${item.row.is_done ? 'checked' : ''}`}
                      aria-label={item.row.is_done ? 'Mark undone' : 'Mark done'}
                      onClick={() => void handleToggleTodo(item)}
                    >
                      <AnimatePresence initial={false}>
                        {item.row.is_done && (
                          <motion.span
                            key="chk"
                            initial={{ scale: 0.4, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.4, opacity: 0 }}
                            transition={{ type: 'spring', stiffness: 520, damping: 26 }}
                            style={{ display: 'inline-flex' }}
                          >
                            <Check size={14} strokeWidth={3} aria-hidden="true" />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </button>
                    <span className="todo-text">{item.text}</span>
                    {confirming ? (
                      <div className="todo-del-confirm">
                        <button
                          type="button"
                          className="todo-confirm-btn"
                          onClick={() => setConfirmDeleteTodoId(null)}
                        >
                          Keep
                        </button>
                        <button
                          type="button"
                          className="todo-confirm-btn danger"
                          onClick={() => void handleDeleteTodo(item.row.id)}
                        >
                          Delete
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="todo-del"
                        aria-label="Delete item"
                        onClick={() => setConfirmDeleteTodoId(item.row.id)}
                      >
                        <X size={18} strokeWidth={2.1} aria-hidden="true" />
                      </button>
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </section>
        </>
      )}
        </motion.div>
      </AnimatePresence>
    </>
  );
}
