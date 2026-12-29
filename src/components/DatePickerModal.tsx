import { useEffect, useMemo, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useTransform } from 'motion/react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { playCozyPop } from '../lib/cozyAudio';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import { supabase } from '../lib/supabase';
import { getDayUtcBounds } from '../lib/timeline';
import { buildMonthCalendarGrid, formatMonthTitle } from '../lib/visitOotd';
import { Portal } from './Portal';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

interface DatePickerModalProps {
  coupleId: string;
  myTz: string;
  selectedDate: string;
  todayDate: string;
  maxDate?: string;
  customActiveDays?: Set<string>;
  favoriteDays?: Set<string>;
  legendText?: string;
  favoriteLegendText?: string;
  onSelectDate: (dateStr: string) => void;
  onClose: () => void;
}

function parseYm(dateStr: string): { year: number; month: number } {
  const [y, m] = dateStr.split('-').map((n) => Number.parseInt(n, 10));
  const now = new Date();
  return {
    year: Number.isFinite(y) ? y : now.getFullYear(),
    month: Number.isFinite(m) ? Math.max(0, Math.min(11, m - 1)) : now.getMonth(),
  };
}

function toLocalYmd(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function DatePickerModal({
  coupleId,
  myTz,
  selectedDate,
  todayDate,
  maxDate,
  customActiveDays,
  favoriteDays,
  legendText = 'Moments recorded',
  favoriteLegendText,
  onSelectDate,
  onClose,
}: DatePickerModalProps) {
  const effectiveMaxDate = maxDate && maxDate > todayDate ? maxDate : todayDate;
  const maxYm = useMemo(() => parseYm(effectiveMaxDate), [effectiveMaxDate]);
  const [view, setView] = useState(() => parseYm(selectedDate));
  const [fetchedActiveDays, setFetchedActiveDays] = useState<Set<string>>(() => {
    if (customActiveDays) return customActiveDays;
    const initYm = parseYm(selectedDate);
    const cached = readOfflineCache<string[]>(
      `clip_days:${coupleId}:${initYm.year}-${initYm.month}:${myTz}`,
    );
    return new Set(cached ?? []);
  });
  const activeDays = customActiveDays ?? fetchedActiveDays;

  const dragY = useMotionValue(0);
  const scrimOpacity = useTransform(dragY, [0, 340], [1, 0.2]);
  const closingRef = useRef(false);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const prevFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    sheetRef.current?.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !closingRef.current) {
        closingRef.current = true;
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (prevFocused && document.contains(prevFocused)) {
        prevFocused.focus({ preventScroll: true });
      }
    };
  }, []);

  const isAtCurrentMonth =
    view.year > maxYm.year || (view.year === maxYm.year && view.month >= maxYm.month);

  useEffect(() => {
    if (customActiveDays) return;
    let active = true;
    const cacheKey = `clip_days:${coupleId}:${view.year}-${view.month}:${myTz}`;
    const cached = readOfflineCache<string[]>(cacheKey);
    if (cached) {
      setFetchedActiveDays(new Set(cached));
    } else {
      setFetchedActiveDays(new Set());
    }

    if (!supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return;
    }

    const mm = String(view.month + 1).padStart(2, '0');
    const lastDay = String(new Date(view.year, view.month + 1, 0).getDate()).padStart(2, '0');
    const startIso = getDayUtcBounds(`${view.year}-${mm}-01`, myTz).startIso;
    const endIso = getDayUtcBounds(`${view.year}-${mm}-${lastDay}`, myTz).endIso;

    void supabase
      .from('clips')
      .select('recorded_at')
      .eq('couple_id', coupleId)
      .gte('recorded_at', startIso)
      .lt('recorded_at', endIso)
      .then(({ data, error }) => {
        if (!active || error || !data) return;
        const found = new Set<string>();
        for (const row of data as Array<{ recorded_at: string }>) {
          found.add(toLocalYmd(row.recorded_at, myTz));
        }
        setFetchedActiveDays(found);
        writeOfflineCache(cacheKey, [...found]);
      });

    return () => {
      active = false;
    };
  }, [coupleId, view.year, view.month, myTz, customActiveDays]);

  const cells = useMemo(
    () => buildMonthCalendarGrid(view.year, view.month),
    [view.year, view.month],
  );

  const shiftMonth = (delta: -1 | 1) => {
    setView((curr) => {
      const next = new Date(curr.year, curr.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const handlePick = (dateStr: string) => {
    playCozyPop();
    onSelectDate(dateStr);
    onClose();
  };

  const showTodayJump = selectedDate !== todayDate || !isAtCurrentMonth;

  return (
    <Portal>
      <motion.div
        className="cal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Choose a day"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        onClick={onClose}
      >
        <motion.div
          className="sheet-backdrop-scrim"
          aria-hidden="true"
          style={{ opacity: scrimOpacity }}
        />

        <motion.div
          ref={sheetRef}
          tabIndex={-1}
          className="cal-sheet"
          style={{ y: dragY }}
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%', transition: { duration: 0.2, ease: [0.32, 0.72, 0, 1] } }}
          transition={{ type: 'spring', stiffness: 380, damping: 36, mass: 0.88 }}
          drag="y"
          dragConstraints={{ top: 0 }}
          dragElastic={{ top: 0.04, bottom: 0.92 }}
          onDragEnd={(_, info) => {
            if (closingRef.current) return;
            if (info.offset.y > 90 || info.velocity.y > 420) {
              closingRef.current = true;
              void animate(dragY, 460, {
                duration: 0.18,
                ease: [0.32, 0.72, 0, 1],
              }).then(() => onCloseRef.current());
            } else {
              void animate(dragY, 0, {
                type: 'spring',
                stiffness: 420,
                damping: 36,
              });
            }
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="sheet-grabber-bar" aria-hidden="true">
            <span className="sheet-grabber" />
          </div>

          <div className="cal-header">
            <div className="cal-month-nav">
              <button
                type="button"
                className="cal-nav-btn"
                aria-label="Previous month"
                onClick={() => shiftMonth(-1)}
              >
                <ChevronLeft size={18} strokeWidth={2.2} aria-hidden="true" />
              </button>
              <h2 className="cal-title">{formatMonthTitle(view.year, view.month)}</h2>
              <button
                type="button"
                className="cal-nav-btn"
                aria-label="Next month"
                disabled={isAtCurrentMonth}
                onClick={() => shiftMonth(1)}
              >
                <ChevronRight size={18} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              className="cal-close-btn"
              aria-label="Close calendar"
              onClick={onClose}
            >
              <X size={17} strokeWidth={2.2} aria-hidden="true" />
            </button>
          </div>

          <div className="cal-weekdays" aria-hidden="true">
            {WEEKDAYS.map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>

          <div className="cal-grid" role="grid" aria-label={formatMonthTitle(view.year, view.month)}>
            {cells.map((cell, idx) => {
              if (!cell.dateStr || cell.day === null) {
                return <span key={`b-${idx}`} className="cal-day-blank" aria-hidden="true" />;
              }
              const dateStr = cell.dateStr;
              const isFuture = dateStr > effectiveMaxDate;
              const isSelected = dateStr === selectedDate;
              const isToday = dateStr === todayDate;
              const hasMoments = activeDays.has(dateStr);
              const isFav = Boolean(favoriteDays?.has(dateStr));

              return (
                <button
                  key={dateStr}
                  type="button"
                  disabled={isFuture}
                  aria-label={`${dateStr}${hasMoments ? ` (${legendText.toLowerCase()})` : ''}${isFav ? ', favorite' : ''}`}
                  aria-pressed={isSelected}
                  className={`cal-day ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''} ${
                    hasMoments ? 'has-dot' : ''
                  }`}
                  onClick={() => handlePick(dateStr)}
                >
                  <span>{cell.day}</span>
                  {hasMoments && (
                    <span className={`cal-day-dot ${isFav ? 'is-fav' : ''}`} aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="cal-footer">
            <div className="cal-legends">
              <span className="cal-legend">
                <span className="cal-legend-dot" aria-hidden="true" />
                <span>{legendText}</span>
              </span>
              {favoriteLegendText && (
                <span className="cal-legend">
                  <span className="cal-legend-dot is-fav" aria-hidden="true" />
                  <span>{favoriteLegendText}</span>
                </span>
              )}
            </div>

            {showTodayJump && (
              <button
                type="button"
                className="cal-today-btn"
                onClick={() => handlePick(todayDate)}
              >
                Today
              </button>
            )}
          </div>
        </motion.div>
      </motion.div>
    </Portal>
  );
}
