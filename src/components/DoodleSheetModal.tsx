import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useTransform,
  type PanInfo,
} from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  PenTool,
  Scissors,
  Send,
  Star,
  Trash2,
  Undo2,
} from 'lucide-react';
import { fireCozyConfetti } from '../lib/confetti';
import { playCozyHeartbeat, playCozyPop } from '../lib/cozyAudio';
import { decryptText } from '../lib/crypto';
import {
  DOODLE_BRUSH_SIZES,
  DOODLE_INKS,
  DOODLE_PAPERS,
  DOODLE_QUICK_REACTIONS,
  DOODLE_STAMP_KINDS,
  decodeDoodlePayload,
  findTopHitObject,
  getPaperHex,
  getPaperInfo,
  isDoodleFresh,
  type DoodlePaperId,
  type DoodlePayload,
  type DoodleStamp,
  type DoodleStampKind,
  type DoodleStroke,
} from '../lib/doodle';
import {
  deleteDoodle,
  saveEncryptedDoodle,
  toggleDoodleFavorite,
  updateDoodlePayload,
} from '../lib/doodleApi';
import { saveBlobToDevice } from '../lib/media';
import { formatError, type DoodleRow, type Profile } from '../lib/supabase';
import {
  DoodleCanvas,
  DoodleStampPreview,
  renderDoodleToPngBlob,
  type DoodleToolMode,
} from './DoodleCanvas';
import { GlidingTabs } from './GlidingTabs';
import { IosSheet } from './IosSheet';
import { ModalHeader } from './ModalHeader';
import { Portal } from './Portal';

interface DrawSnapshot {
  strokes: DoodleStroke[];
  stamps: DoodleStamp[];
}

const MAX_UNDO_SNAPSHOTS = 40;
const EDGE_START_PX = 36;

interface DoodleSheetModalProps {
  coupleId: string;
  myProfile: Profile;
  partnerProfile: Profile | null;
  aesKey: CryptoKey;
  doodles: DoodleRow[];
  initialTab?: 'draw' | 'board';
  initialDoodleId?: string | null;
  initialFilterFavs?: boolean;
  onRefresh: () => void;
  onDoodleSaved: (row: DoodleRow) => void;
  onDoodleUpdated: (row: DoodleRow) => void;
  onDoodleDeleted: (id: string) => void;
  onClose: () => void;
}

export function DoodleSheetModal({
  coupleId,
  myProfile,
  partnerProfile,
  aesKey,
  doodles,
  initialTab,
  initialDoodleId = null,
  initialFilterFavs = false,
  onRefresh,
  onDoodleSaved,
  onDoodleUpdated,
  onDoodleDeleted,
  onClose,
}: DoodleSheetModalProps) {
  const newestPartnerFresh = Boolean(
    doodles[0] &&
      partnerProfile &&
      doodles[0].author_id === partnerProfile.id &&
      isDoodleFresh(doodles[0].created_at),
  );

  const [tab, setTab] = useState<'draw' | 'board'>(
    () => initialTab ?? (newestPartnerFresh ? 'board' : 'draw'),
  );

  // Drawing state
  const [paper, setPaper] = useState<DoodlePaperId>('linen');
  const [brushColor, setBrushColor] = useState<string>(DOODLE_INKS[0]);
  const [brushSize, setBrushSize] = useState<number>(DOODLE_BRUSH_SIZES[1]);
  const [toolMode, setToolMode] = useState<DoodleToolMode>('draw');
  const [strokes, setStrokes] = useState<DoodleStroke[]>([]);
  const [stamps, setStamps] = useState<DoodleStamp[]>([]);
  const [activeStamp, setActiveStamp] = useState<DoodleStampKind | null>(null);
  const [undoStack, setUndoStack] = useState<DrawSnapshot[]>([]);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const nextOrderRef = useRef(1);
  const eraseSnapshotPushedRef = useRef(false);

  // Board state
  const [filterFavs, setFilterFavs] = useState(Boolean(initialFilterFavs));
  const [selectedId, setSelectedId] = useState<string | null>(
    () => initialDoodleId ?? doodles[0]?.id ?? null,
  );
  const [peekDir, setPeekDir] = useState<1 | -1>(1);
  const [decryptedMap, setDecryptedMap] = useState<Record<string, DoodlePayload>>({});

  useEffect(() => {
    if (initialDoodleId) {
      setSelectedId(initialDoodleId);
    }
  }, [initialDoodleId]);
  const [busyAction, setBusyAction] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  const showStatus = (msg: string, ms = 1600) => {
    setStatusMsg(msg);
    if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setStatusMsg(null), ms);
  };

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  // Swipe-to-peek stack MotionValues
  const dragX = useMotionValue(0);
  const topRotate = useTransform(dragX, [-220, 0, 220], [-11, -1.1, 11]);
  const topLiftY = useTransform(dragX, [-180, 0, 180], [-10, 0, -10]);
  const topOpacity = useTransform(dragX, [-280, -140, 0, 140, 280], [0.25, 0.92, 1, 0.92, 0.25]);
  const underScale = useTransform(dragX, [-200, 0, 200], [1, 0.94, 1]);
  const underY = useTransform(dragX, [-200, 0, 200], [0, 8, 0]);
  const underRotate = useTransform(dragX, [-200, 0, 200], [0, 2.2, 0]);
  const underOpacity = useTransform(dragX, [-200, 0, 200], [1, 0.86, 1]);
  const thirdScale = useTransform(dragX, [-200, 0, 200], [0.94, 0.89, 0.94]);
  const thirdY = useTransform(dragX, [-200, 0, 200], [8, 15, 8]);
  const stackAnimBusyRef = useRef(false);
  const stackTouchEdgeRef = useRef(false);

  useEffect(() => {
    onRefresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Decrypt doodle payloads (keyed by id + iv)
  useEffect(() => {
    let active = true;
    const missing = doodles.filter((r) => !decryptedMap[`${r.id}:${r.payload_iv}`]);
    if (missing.length === 0) return;

    void Promise.all(
      missing.map(async (row) => {
        try {
          const raw = await decryptText(aesKey, {
            ciphertext: row.payload_ciphertext,
            iv: row.payload_iv,
          });
          return [`${row.id}:${row.payload_iv}`, decodeDoodlePayload(raw)] as const;
        } catch {
          const fallback: DoodlePayload = {
            v: 1,
            paper: 'linen',
            strokes: [],
            note: 'Locked doodle',
          };
          return [`${row.id}:${row.payload_iv}`, fallback] as const;
        }
      }),
    ).then((entries) => {
      if (!active) return;
      setDecryptedMap((prev) => {
        const next = { ...prev };
        for (const [k, v] of entries) next[k] = v;
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [doodles, aesKey, decryptedMap]);

  const filteredDoodles = useMemo(
    () => (filterFavs ? doodles.filter((d) => d.is_favorite) : doodles),
    [doodles, filterFavs],
  );

  const activeIndex = useMemo(() => {
    if (filteredDoodles.length === 0) return -1;
    const idx = filteredDoodles.findIndex((d) => d.id === selectedId);
    return idx >= 0 ? idx : 0;
  }, [filteredDoodles, selectedId]);

  const activeDoodle = activeIndex >= 0 ? filteredDoodles[activeIndex] : null;
  const peekDoodle =
    filteredDoodles.length > 1 && activeIndex >= 0
      ? filteredDoodles[
          (activeIndex + peekDir + filteredDoodles.length) % filteredDoodles.length
        ]
      : null;
  const thirdDoodle =
    filteredDoodles.length > 2 && activeIndex >= 0
      ? filteredDoodles[
          (activeIndex + peekDir * 2 + filteredDoodles.length) % filteredDoodles.length
        ]
      : null;

  useEffect(() => {
    setConfirmDelete(false);
  }, [activeDoodle?.id, filterFavs]);

  const getPayloadForRow = (row: DoodleRow | null): DoodlePayload => {
    if (!row) return { v: 1, paper: 'linen', strokes: [] };
    return (
      decryptedMap[`${row.id}:${row.payload_iv}`] ?? {
        v: 1,
        paper: 'linen',
        strokes: [],
      }
    );
  };

  const activePayload = getPayloadForRow(activeDoodle);
  const peekPayload = getPayloadForRow(peekDoodle);
  const thirdPayload = getPayloadForRow(thirdDoodle);

  const draftPayload: DoodlePayload = useMemo(
    () => ({
      v: 1,
      paper,
      note,
      strokes,
      ...(stamps.length > 0 ? { stamps } : {}),
    }),
    [paper, note, strokes, stamps],
  );

  const paperInfo = getPaperInfo(paper);
  const activeStrokeColor = toolMode === 'pixel_erase' ? getPaperHex(paper) : brushColor;

  const pushSnapshot = (currStrokes: DoodleStroke[], currStamps: DoodleStamp[]) => {
    setUndoStack((prev) => [
      ...prev.slice(-(MAX_UNDO_SNAPSHOTS - 1)),
      { strokes: currStrokes, stamps: currStamps },
    ]);
  };

  const handleCyclePaper = () => {
    const idx = DOODLE_PAPERS.findIndex((p) => p.id === paper);
    const next = DOODLE_PAPERS[(idx + 1) % DOODLE_PAPERS.length];
    setPaper(next.id);
    if (next.isDark && brushColor === '#2D2420') {
      setBrushColor('#FFF9F2');
    } else if (!next.isDark && brushColor === '#FFF9F2') {
      setBrushColor('#2D2420');
    }
    if (toolMode === 'pixel_erase' || toolMode === 'object_erase') {
      setToolMode('draw');
    }
  };

  const handleObjectEraseStart = () => {
    eraseSnapshotPushedRef.current = false;
  };

  const handleObjectEraseAt = (nx: number, ny: number) => {
    const hit = findTopHitObject(strokes, stamps, nx, ny);
    if (!hit) return;

    if (!eraseSnapshotPushedRef.current) {
      eraseSnapshotPushedRef.current = true;
      pushSnapshot(strokes, stamps);
    }

    playCozyPop();
    if (hit.kind === 'stamp') {
      setStamps((prev) => prev.filter((_, i) => i !== hit.index));
    } else {
      setStrokes((prev) => prev.filter((_, i) => i !== hit.index));
    }
  };

  const handleSend = async () => {
    if (strokes.length === 0 && stamps.length === 0 && !note.trim()) {
      setError('Draw something, tap a stamp, or add a short note first.');
      return;
    }
    setError(null);
    setStatusMsg(null);
    setSending(true);
    const payloadToSave: DoodlePayload = {
      v: 1,
      paper,
      note: note.trim() || undefined,
      strokes,
      ...(stamps.length > 0 ? { stamps } : {}),
    };
    try {
      const saved = await saveEncryptedDoodle({
        coupleId,
        authorId: myProfile.id,
        payload: payloadToSave,
        aesKey,
      });
      setDecryptedMap((prev) => ({
        ...prev,
        [`${saved.id}:${saved.payload_iv}`]: payloadToSave,
      }));
      onDoodleSaved(saved);
      setStrokes([]);
      setStamps([]);
      setUndoStack([]);
      nextOrderRef.current = 1;
      setActiveStamp(null);
      setToolMode('draw');
      setNote('');
      setSelectedId(saved.id);
      setTab('board');
      fireCozyConfetti();
      showStatus('Sent to Doodle Board!');
    } catch (err) {
      setError(formatError(err, 'Could not send doodle.'));
    } finally {
      setSending(false);
    }
  };

  const stepBoardCard = (direction: 1 | -1) => {
    if (filteredDoodles.length <= 1 || activeIndex < 0 || stackAnimBusyRef.current) return;
    stackAnimBusyRef.current = true;
    setPeekDir(direction);
    const exitTarget = direction === 1 ? -340 : 340;
    void animate(dragX, exitTarget, {
      duration: 0.2,
      ease: [0.32, 0.72, 0, 1],
    }).then(() => {
      const nextIdx =
        (activeIndex + direction + filteredDoodles.length) % filteredDoodles.length;
      setSelectedId(filteredDoodles[nextIdx].id);
      dragX.set(0);
      setPeekDir(1);
      stackAnimBusyRef.current = false;
    });
  };

  const handleStackDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (stackTouchEdgeRef.current || filteredDoodles.length <= 1 || stackAnimBusyRef.current) {
      void animate(dragX, 0, { type: 'spring', stiffness: 420, damping: 32 }).then(() => {
        setPeekDir(1);
      });
      return;
    }
    if (info.offset.x < -76 || info.velocity.x < -380) {
      stepBoardCard(1);
    } else if (info.offset.x > 76 || info.velocity.x > 380) {
      stepBoardCard(-1);
    } else {
      void animate(dragX, 0, { type: 'spring', stiffness: 420, damping: 32 }).then(() => {
        setPeekDir(1);
      });
    }
  };

  const handleToggleFav = async () => {
    if (!activeDoodle || busyAction) return;
    setError(null);
    setBusyAction(true);
    try {
      const updated = await toggleDoodleFavorite(activeDoodle.id, !activeDoodle.is_favorite);
      onDoodleUpdated(updated);
      showStatus(updated.is_favorite ? 'Starred!' : 'Unstarred');
    } catch (err) {
      setError(formatError(err, 'Could not update favorite.'));
    } finally {
      setBusyAction(false);
    }
  };

  const handleSavePng = async () => {
    if (!activeDoodle || busyAction) return;
    setError(null);
    setBusyAction(true);
    try {
      const blob = await renderDoodleToPngBlob(activePayload, 1080);
      const datePart = activeDoodle.created_at.slice(0, 10);
      const res = await saveBlobToDevice(blob, `kristance-doodle-${datePart}.png`);
      if (res === 'shared') showStatus('Shared / saved!');
      else if (res === 'downloaded') showStatus('Downloaded PNG');
    } catch (err) {
      setError(formatError(err, 'Could not export image.'));
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleReaction = async (emoji: string) => {
    if (!activeDoodle || !activePayload || busyAction) return;
    const prevMap = activePayload.reactions ?? {};
    const nextMap: Record<string, string> = { ...prevMap };
    if (nextMap[myProfile.id] === emoji) {
      delete nextMap[myProfile.id];
    } else {
      nextMap[myProfile.id] = emoji;
    }
    const nextPayload: DoodlePayload = {
      ...activePayload,
      reactions: Object.keys(nextMap).length > 0 ? nextMap : undefined,
    };
    setError(null);
    setBusyAction(true);
    try {
      const updated = await updateDoodlePayload({
        doodleId: activeDoodle.id,
        payload: nextPayload,
        aesKey,
      });
      if (nextMap[myProfile.id]) playCozyHeartbeat();
      setDecryptedMap((prev) => ({
        ...prev,
        [`${updated.id}:${updated.payload_iv}`]: nextPayload,
      }));
      onDoodleUpdated(updated);
    } catch (err) {
      setError(formatError(err, 'Could not save reaction.'));
    } finally {
      setBusyAction(false);
    }
  };

  const handleDoodleBack = () => {
    if (!activePayload) return;
    const maxOrder = Math.max(
      0,
      ...activePayload.strokes.map((s) => s.order ?? 0),
      ...(activePayload.stamps ?? []).map((st) => st.order ?? 0),
    );
    nextOrderRef.current = maxOrder + 1;
    setPaper(activePayload.paper);
    setStrokes(activePayload.strokes.map((s) => ({ ...s, points: [...s.points] })));
    setStamps((activePayload.stamps ?? []).map((st) => ({ ...st })));
    setUndoStack([]);
    setToolMode('draw');
    setActiveStamp(null);
    setNote('');
    setTab('draw');
    playCozyPop();
    showStatus('Loaded note — sketch right back!');
  };

  const handleDelete = async () => {
    if (!activeDoodle || busyAction) return;
    setError(null);
    setBusyAction(true);
    try {
      await deleteDoodle(activeDoodle.id);
      onDoodleDeleted(activeDoodle.id);
      setConfirmDelete(false);
      showStatus('Deleted doodle');
    } catch (err) {
      setError(formatError(err, 'Could not delete doodle.'));
    } finally {
      setBusyAction(false);
    }
  };

  const toolHint =
    toolMode === 'object_erase'
      ? 'Tap or swipe over any stroke or stamp to remove it.'
      : toolMode === 'pixel_erase'
        ? 'Paint over parts of strokes or stamps to erase.'
        : toolMode === 'stamp' && activeStamp
          ? `Tap the canvas to drop a ${activeStamp} stamp.`
          : null;

  const formatDoodleDate = (iso: string) =>
    new Date(iso).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

  return (
    <IosSheet
      ariaLabel="Doodle Board"
      onClose={onClose}
      header={
        <ModalHeader
          title="Doodle Board"
          subtitle="Encrypted sketches & sticky notes"
          leftLabel="Done"
          leftIcon="close"
          onLeftClick={onClose}
        />
      }
    >
      <GlidingTabs
        layoutId="doodle-tabs"
        ariaLabel="Doodle Board views"
        value={tab}
        onChange={(next) => {
          setError(null);
          if (next === 'draw') setStatusMsg(null);
          setTab(next);
        }}
        options={[
          { value: 'draw', label: 'Draw' },
          { value: 'board', label: `Board (${doodles.length})` },
        ]}
      />

      {error && <div className="notice notice-danger">{error}</div>}
      <Portal>
        <AnimatePresence>
          {statusMsg && (
            <div className="sheet-toast-wrap">
              <motion.div
                className="sheet-toast-pill"
                role="status"
                initial={{ opacity: 0, y: 12, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.94 }}
                transition={{ duration: 0.16 }}
              >
                {statusMsg}
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </Portal>

      {tab === 'draw' ? (
        <section className="card" style={{ gap: 10 }}>
          <div className="doodle-canvas-frame">
            <DoodleCanvas
              payload={draftPayload}
              interactive
              toolMode={toolMode}
              brushColor={activeStrokeColor}
              brushSize={toolMode === 'pixel_erase' ? Math.max(14, brushSize * 2) : brushSize}
              activeStamp={toolMode === 'stamp' ? activeStamp : null}
              onStrokeComplete={(stroke) => {
                pushSnapshot(strokes, stamps);
                const orderedStroke: DoodleStroke = {
                  ...stroke,
                  order: nextOrderRef.current++,
                };
                setStrokes((prev) => [...prev, orderedStroke]);
              }}
              onStampPlace={(stamp) => {
                pushSnapshot(strokes, stamps);
                playCozyPop();
                const orderedStamp: DoodleStamp = {
                  ...stamp,
                  order: nextOrderRef.current++,
                };
                setStamps((prev) => [...prev, orderedStamp]);
              }}
              onObjectEraseStart={handleObjectEraseStart}
              onObjectEraseAt={handleObjectEraseAt}
              className="doodle-canvas-el"
            />
          </div>

          <div className="doodle-toolbar">
            <div className="doodle-ink-row">
              {DOODLE_INKS.map((hex) => {
                const active = (toolMode === 'draw' || toolMode === 'stamp') && brushColor === hex;
                return (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Ink color ${hex}`}
                    className={`doodle-ink-swatch ${active ? 'active' : ''}`}
                    style={{ background: hex }}
                    onClick={() => {
                      setBrushColor(hex);
                      if (toolMode === 'pixel_erase' || toolMode === 'object_erase') {
                        setToolMode('draw');
                      }
                    }}
                  />
                );
              })}

              <div className="doodle-eraser-group" role="group" aria-label="Eraser modes">
                <button
                  type="button"
                  aria-label="Pixel eraser"
                  aria-pressed={toolMode === 'pixel_erase'}
                  className={`doodle-mode-pill ${toolMode === 'pixel_erase' ? 'active' : ''}`}
                  onClick={() => {
                    setActiveStamp(null);
                    setToolMode((m) => (m === 'pixel_erase' ? 'draw' : 'pixel_erase'));
                  }}
                >
                  <Eraser size={13} strokeWidth={2.2} aria-hidden="true" />
                  <span>Pixel</span>
                </button>
                <button
                  type="button"
                  aria-label="Object eraser"
                  aria-pressed={toolMode === 'object_erase'}
                  className={`doodle-mode-pill ${toolMode === 'object_erase' ? 'active' : ''}`}
                  onClick={() => {
                    setActiveStamp(null);
                    setToolMode((m) => (m === 'object_erase' ? 'draw' : 'object_erase'));
                  }}
                >
                  <Scissors size={13} strokeWidth={2.2} aria-hidden="true" />
                  <span>Object</span>
                </button>
              </div>
            </div>

            <div className="doodle-stamp-row" role="group" aria-label="Stamps">
              <span className="helper-text" style={{ fontSize: 11.5, marginRight: 2 }}>Stamps:</span>
              {DOODLE_STAMP_KINDS.map((st) => {
                const isOn = toolMode === 'stamp' && activeStamp === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    aria-label={`${st.label} stamp`}
                    aria-pressed={isOn}
                    className={`doodle-tool-btn doodle-stamp-btn ${isOn ? 'active' : ''}`}
                    onClick={() => {
                      if (isOn) {
                        setActiveStamp(null);
                        setToolMode('draw');
                      } else {
                        setActiveStamp(st.id);
                        setToolMode('stamp');
                      }
                    }}
                  >
                    <DoodleStampPreview kind={st.id} color={brushColor} size={18} />
                  </button>
                );
              })}
            </div>

            {toolHint && <div className="doodle-tool-hint">{toolHint}</div>}

            <div className="doodle-tool-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {DOODLE_BRUSH_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    aria-label={`Brush size ${sz}`}
                    className={`doodle-tool-btn ${
                      (toolMode === 'draw' || toolMode === 'pixel_erase') && brushSize === sz
                        ? 'active'
                        : ''
                    }`}
                    onClick={() => {
                      setBrushSize(sz);
                      if (toolMode === 'stamp' || toolMode === 'object_erase') {
                        setActiveStamp(null);
                        setToolMode('draw');
                      }
                    }}
                  >
                    <span
                      className="doodle-size-dot"
                      style={{
                        width: Math.max(5, Math.round(sz * 0.9)),
                        height: Math.max(5, Math.round(sz * 0.9)),
                      }}
                    />
                  </button>
                ))}
              </div>

              <button type="button" className="doodle-paper-btn" onClick={handleCyclePaper}>
                <span
                  className="doodle-paper-swatch"
                  style={{ background: paperInfo.hex }}
                  aria-hidden="true"
                />
                <span>{paperInfo.label}</span>
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  aria-label="Undo last action"
                  className="doodle-tool-btn"
                  disabled={undoStack.length === 0}
                  onClick={() => {
                    const last = undoStack[undoStack.length - 1];
                    if (!last) return;
                    setStrokes(last.strokes);
                    setStamps(last.stamps);
                    setUndoStack((prev) => prev.slice(0, -1));
                  }}
                >
                  <Undo2 size={15} strokeWidth={2.2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Clear canvas"
                  className="doodle-tool-btn"
                  disabled={strokes.length === 0 && stamps.length === 0}
                  onClick={() => {
                    pushSnapshot(strokes, stamps);
                    setStrokes([]);
                    setStamps([]);
                  }}
                >
                  <Trash2 size={15} strokeWidth={2.2} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <input
            type="text"
            className="text-input-plain"
            placeholder="Add a sticky note (optional)"
            maxLength={100}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />

          <button
            type="button"
            className="btn btn-primary btn-full inline-icon"
            style={{ justifyContent: 'center' }}
            disabled={sending || (strokes.length === 0 && stamps.length === 0 && !note.trim())}
            onClick={() => void handleSend()}
          >
            <Send size={16} strokeWidth={2.1} aria-hidden="true" />
            <span>{sending ? 'Sending...' : 'Send Doodle'}</span>
          </button>
        </section>
      ) : (
        <div className="doodle-board-wrap">
          <div className="doodle-board-topbar">
            <div className="btn-row" style={{ gap: 6 }}>
              <button
                type="button"
                className={`room-view-toggle ${!filterFavs ? 'active-pill' : ''}`}
                onClick={() => setFilterFavs(false)}
              >
                All ({doodles.length})
              </button>
              <button
                type="button"
                className={`room-view-toggle inline-icon ${filterFavs ? 'active-pill' : ''}`}
                style={{ gap: 4 }}
                onClick={() => setFilterFavs(true)}
              >
                <Star size={11} fill={filterFavs ? 'currentColor' : 'none'} aria-hidden="true" />
                <span>{doodles.filter((d) => d.is_favorite).length}</span>
              </button>
            </div>

            <div className="doodle-board-right">
              {filteredDoodles.length > 0 && (
                <span className="doodle-board-count">
                  {activeIndex + 1} / {filteredDoodles.length}
                </span>
              )}
              <button
                type="button"
                className="record-pill-btn inline-icon"
                style={{ gap: 4, minHeight: 34, padding: '0 11px', fontSize: 12 }}
                onClick={() => setTab('draw')}
              >
                <PenTool size={12} strokeWidth={2.2} aria-hidden="true" />
                <span>Draw</span>
              </button>
            </div>
          </div>

          {!activeDoodle ? (
            <section className="card" style={{ padding: '28px 16px', textAlign: 'center' }}>
              <p className="helper-text" style={{ margin: 0 }}>
                {filterFavs
                  ? 'No starred doodles yet — tap the star on any note to keep it forever.'
                  : 'No doodles yet — leave the first sketch or sticky note!'}
              </p>
            </section>
          ) : (
            <>
              <div className="doodle-stack-stage">
                {thirdDoodle && (
                  <motion.div
                    className="doodle-stack-card is-back"
                    style={{
                      background: getPaperHex(thirdPayload.paper),
                      scale: thirdScale,
                      y: thirdY,
                      rotate: -2.4,
                    }}
                    aria-hidden="true"
                  >
                    <DoodleCanvas payload={thirdPayload} className="doodle-canvas-el" />
                  </motion.div>
                )}

                {peekDoodle && (
                  <motion.div
                    className="doodle-stack-card is-peek"
                    style={{
                      background: getPaperHex(peekPayload.paper),
                      scale: underScale,
                      y: underY,
                      rotate: underRotate,
                      opacity: underOpacity,
                    }}
                    aria-hidden="true"
                  >
                    <span className="doodle-washi-tape" aria-hidden="true" />
                    <div className="doodle-note-canvas-box">
                      <DoodleCanvas payload={peekPayload} className="doodle-canvas-el" />
                    </div>
                    {peekPayload.note && (
                      <div
                        className="doodle-note-handwriting"
                        style={{ color: getPaperInfo(peekPayload.paper).defaultInk }}
                      >
                        {peekPayload.note}
                      </div>
                    )}
                  </motion.div>
                )}

                <motion.div
                  key={activeDoodle.id}
                  className="doodle-stack-card is-top"
                  style={{
                    background: getPaperHex(activePayload.paper),
                    x: dragX,
                    y: topLiftY,
                    rotate: topRotate,
                    opacity: topOpacity,
                  }}
                  drag={filteredDoodles.length > 1 ? 'x' : false}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.85}
                  onTouchStart={(e) => {
                    const touch = e.touches[0];
                    stackTouchEdgeRef.current = Boolean(touch && touch.clientX <= EDGE_START_PX);
                  }}
                  onDrag={(_, info) => {
                    if (Math.abs(info.offset.x) > 4) {
                      const nextDir: 1 | -1 = info.offset.x > 0 ? -1 : 1;
                      setPeekDir((curr) => (curr === nextDir ? curr : nextDir));
                    }
                  }}
                  onDragEnd={handleStackDragEnd}
                >
                  <span className="doodle-washi-tape" aria-hidden="true" />
                  <div className="doodle-note-canvas-box">
                    <DoodleCanvas payload={activePayload} className="doodle-canvas-el" />
                  </div>

                  {activePayload.note && (
                    <div
                      className="doodle-note-handwriting"
                      style={{ color: getPaperInfo(activePayload.paper).defaultInk }}
                    >
                      {activePayload.note}
                    </div>
                  )}

                  <div
                    className={`doodle-note-meta ${
                      getPaperInfo(activePayload.paper).isDark ? 'is-dark' : ''
                    }`}
                  >
                    <span className="doodle-note-author">
                      {activeDoodle.author_id === myProfile.id
                        ? myProfile.display_name
                        : partnerProfile?.display_name ?? 'Partner'}
                    </span>
                    <span className="doodle-note-dot" aria-hidden="true">·</span>
                    <span className="doodle-note-date">
                      {formatDoodleDate(activeDoodle.created_at)}
                    </span>
                    {activeDoodle.is_favorite && (
                      <span className="doodle-note-fav-badge" aria-label="Starred">
                        <Star size={11} fill="currentColor" strokeWidth={2} aria-hidden="true" />
                      </span>
                    )}
                  </div>
                </motion.div>
              </div>

              {filteredDoodles.length > 1 && (
                <div className="doodle-swipe-hint">Swipe note to peek next</div>
              )}

              <div className="doodle-engage-bar">
                <div className="reaction-pill-bar" role="group" aria-label="React to this doodle">
                  {DOODLE_QUICK_REACTIONS.map((emoji) => {
                    const myRx = activePayload.reactions?.[myProfile.id];
                    const partnerRx = partnerProfile
                      ? activePayload.reactions?.[partnerProfile.id]
                      : undefined;
                    const active = myRx === emoji;
                    const partnerPicked = partnerRx === emoji;
                    return (
                      <button
                        key={emoji}
                        type="button"
                        disabled={busyAction}
                        className={`reaction-pill-btn ${active ? 'active' : ''} ${partnerPicked ? 'partner-picked' : ''}`}
                        onClick={() => void handleToggleReaction(emoji)}
                      >
                        <span>{emoji}</span>
                        {partnerPicked && (
                          <span
                            className="reaction-partner-dot"
                            aria-label={`${partnerProfile?.display_name ?? 'Partner'} reacted`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className="doodle-back-btn"
                  disabled={busyAction}
                  onClick={handleDoodleBack}
                >
                  <PenTool size={13} strokeWidth={2.2} aria-hidden="true" />
                  <span>Doodle Back</span>
                </button>
              </div>

              <div className="doodle-stack-dock">
                <button
                  type="button"
                  className="doodle-dock-btn"
                  aria-label="Previous doodle"
                  disabled={filteredDoodles.length <= 1}
                  onClick={() => stepBoardCard(-1)}
                >
                  <ChevronLeft size={19} strokeWidth={2.2} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  className={`doodle-dock-btn ${activeDoodle.is_favorite ? 'is-starred' : ''}`}
                  aria-label={activeDoodle.is_favorite ? 'Unstar doodle' : 'Star doodle'}
                  disabled={busyAction}
                  onClick={() => void handleToggleFav()}
                >
                  <Star
                    size={17}
                    fill={activeDoodle.is_favorite ? 'currentColor' : 'none'}
                    strokeWidth={2.1}
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  className="doodle-dock-btn"
                  aria-label="Save doodle to iPhone"
                  disabled={busyAction}
                  onClick={() => void handleSavePng()}
                >
                  <Download size={17} strokeWidth={2.1} aria-hidden="true" />
                </button>

                {!confirmDelete ? (
                  <button
                    type="button"
                    className="doodle-dock-btn danger"
                    aria-label="Delete doodle"
                    disabled={busyAction}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 size={17} strokeWidth={2.1} aria-hidden="true" />
                  </button>
                ) : (
                  <div className="doodle-dock-confirm">
                    <button
                      type="button"
                      className="doodle-confirm-yes"
                      disabled={busyAction}
                      onClick={() => void handleDelete()}
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      className="doodle-confirm-no"
                      disabled={busyAction}
                      onClick={() => setConfirmDelete(false)}
                    >
                      Cancel
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  className="doodle-dock-btn"
                  aria-label="Next doodle"
                  disabled={filteredDoodles.length <= 1}
                  onClick={() => stepBoardCard(1)}
                >
                  <ChevronRight size={19} strokeWidth={2.2} aria-hidden="true" />
                </button>
              </div>

              {filteredDoodles.length > 1 && (
                <div className="doodle-thumb-strip" role="listbox" aria-label="Saved doodles">
                  {filteredDoodles.map((row) => {
                    const p = getPayloadForRow(row);
                    const active = row.id === activeDoodle.id;
                    return (
                      <button
                        key={row.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        className={`doodle-thumb-btn ${active ? 'active' : ''}`}
                        onClick={() => setSelectedId(row.id)}
                      >
                        <DoodleCanvas payload={p} className="doodle-canvas-el" />
                        {row.is_favorite && (
                          <span className="doodle-thumb-star" aria-hidden="true">
                            <Star size={9} fill="currentColor" strokeWidth={2} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </IosSheet>
  );
}
