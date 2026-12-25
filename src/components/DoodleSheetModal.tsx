import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Eraser,
  Flower2,
  Heart,
  PawPrint,
  PenTool,
  Send,
  Sparkles,
  Star,
  Trash2,
  Undo2,
} from 'lucide-react';
import { fireCozyConfetti } from '../lib/confetti';
import { playCozyPop } from '../lib/cozyAudio';
import { decryptText } from '../lib/crypto';
import {
  DOODLE_BRUSH_SIZES,
  DOODLE_INKS,
  DOODLE_PAPERS,
  DOODLE_STAMP_KINDS,
  decodeDoodlePayload,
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
} from '../lib/doodleApi';
import { saveBlobToDevice } from '../lib/media';
import { formatError, type DoodleRow, type Profile } from '../lib/supabase';
import { DoodleCanvas, renderDoodleToPngBlob } from './DoodleCanvas';
import { GlidingTabs } from './GlidingTabs';
import { IosSheet } from './IosSheet';
import { ModalHeader } from './ModalHeader';

function StampGlyph({ kind }: { kind: DoodleStampKind }) {
  const props = { size: 15, strokeWidth: 2.1, 'aria-hidden': true as const };
  switch (kind) {
    case 'heart':
      return <Heart {...props} fill="currentColor" />;
    case 'star':
      return <Star {...props} fill="currentColor" />;
    case 'sparkle':
      return <Sparkles {...props} />;
    case 'flower':
      return <Flower2 {...props} />;
    case 'paw':
      return <PawPrint {...props} />;
  }
}

interface DoodleSheetModalProps {
  coupleId: string;
  myProfile: Profile;
  partnerProfile: Profile | null;
  aesKey: CryptoKey;
  doodles: DoodleRow[];
  initialTab?: 'draw' | 'board';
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
  const [erasing, setErasing] = useState(false);
  const [strokes, setStrokes] = useState<DoodleStroke[]>([]);
  const [stamps, setStamps] = useState<DoodleStamp[]>([]);
  const [activeStamp, setActiveStamp] = useState<DoodleStampKind | null>(null);
  const [history, setHistory] = useState<Array<'stroke' | 'stamp'>>([]);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  // Board state
  const [filterFavs, setFilterFavs] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(doodles[0]?.id ?? null);
  const [decryptedMap, setDecryptedMap] = useState<Record<string, DoodlePayload>>({});
  const [busyAction, setBusyAction] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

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

  const activeDoodle = useMemo(() => {
    if (filteredDoodles.length === 0) return null;
    return filteredDoodles.find((d) => d.id === selectedId) ?? filteredDoodles[0];
  }, [filteredDoodles, selectedId]);

  const activePayload: DoodlePayload = activeDoodle
    ? decryptedMap[`${activeDoodle.id}:${activeDoodle.payload_iv}`] ?? {
        v: 1,
        paper: 'linen',
        strokes: [],
      }
    : { v: 1, paper: 'linen', strokes: [] };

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
  const activeStrokeColor = erasing ? getPaperHex(paper) : brushColor;

  const handleCyclePaper = () => {
    const idx = DOODLE_PAPERS.findIndex((p) => p.id === paper);
    const next = DOODLE_PAPERS[(idx + 1) % DOODLE_PAPERS.length];
    setPaper(next.id);
    if (next.isDark && brushColor === '#2D2420') {
      setBrushColor('#FFF9F2');
    } else if (!next.isDark && brushColor === '#FFF9F2') {
      setBrushColor('#2D2420');
    }
    setErasing(false);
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
      setHistory([]);
      setActiveStamp(null);
      setNote('');
      setErasing(false);
      setSelectedId(saved.id);
      setTab('board');
      fireCozyConfetti();
      setStatusMsg('Sent to your partner’s Doodle Board!');
    } catch (err) {
      setError(formatError(err, 'Could not send doodle.'));
    } finally {
      setSending(false);
    }
  };

  const handleToggleFav = async () => {
    if (!activeDoodle || busyAction) return;
    setError(null);
    setBusyAction(true);
    try {
      const updated = await toggleDoodleFavorite(activeDoodle.id, !activeDoodle.is_favorite);
      onDoodleUpdated(updated);
      setStatusMsg(updated.is_favorite ? 'Starred! Saved beyond 30 days.' : 'Removed from favorites.');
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
      if (res === 'shared') setStatusMsg('Shared / saved!');
      else if (res === 'downloaded') setStatusMsg('Downloaded PNG image.');
    } catch (err) {
      setError(formatError(err, 'Could not export image.'));
    } finally {
      setBusyAction(false);
    }
  };

  const handleDelete = async () => {
    if (!activeDoodle || busyAction) return;
    setError(null);
    setBusyAction(true);
    try {
      await deleteDoodle(activeDoodle.id);
      onDoodleDeleted(activeDoodle.id);
      setStatusMsg('Deleted doodle.');
    } catch (err) {
      setError(formatError(err, 'Could not delete doodle.'));
    } finally {
      setBusyAction(false);
    }
  };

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
      {statusMsg && <div className="notice notice-sage">{statusMsg}</div>}

      {tab === 'draw' ? (
        <section className="card" style={{ gap: 10 }}>
          <div className="doodle-canvas-frame">
            <DoodleCanvas
              payload={draftPayload}
              interactive
              brushColor={activeStrokeColor}
              brushSize={erasing ? Math.max(14, brushSize * 2) : brushSize}
              activeStamp={erasing ? null : activeStamp}
              onStrokeComplete={(stroke) => {
                setStrokes((prev) => [...prev, stroke]);
                setHistory((prev) => [...prev, 'stroke']);
              }}
              onStampPlace={(stamp) => {
                playCozyPop();
                setStamps((prev) => [...prev, stamp]);
                setHistory((prev) => [...prev, 'stamp']);
              }}
              className="doodle-canvas-el"
            />
          </div>

          <div className="doodle-toolbar">
            <div className="doodle-ink-row">
              {DOODLE_INKS.map((hex) => {
                const active = !erasing && brushColor === hex;
                return (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Ink color ${hex}`}
                    className={`doodle-ink-swatch ${active ? 'active' : ''}`}
                    style={{ background: hex }}
                    onClick={() => {
                      setErasing(false);
                      setBrushColor(hex);
                    }}
                  />
                );
              })}
              <button
                type="button"
                aria-label="Eraser"
                className={`doodle-tool-btn ${erasing ? 'active' : ''}`}
                onClick={() => {
                  setActiveStamp(null);
                  setErasing((v) => !v);
                }}
              >
                <Eraser size={15} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>

            <div className="doodle-stamp-row" role="group" aria-label="Stamps">
              <span className="helper-text" style={{ fontSize: 11.5, marginRight: 2 }}>Stamps:</span>
              {DOODLE_STAMP_KINDS.map((st) => {
                const isOn = !erasing && activeStamp === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    aria-label={`${st.label} stamp`}
                    aria-pressed={isOn}
                    className={`doodle-tool-btn ${isOn ? 'active' : ''}`}
                    onClick={() => {
                      setErasing(false);
                      setActiveStamp((curr) => (curr === st.id ? null : st.id));
                    }}
                  >
                    <StampGlyph kind={st.id} />
                  </button>
                );
              })}
            </div>

            <div className="doodle-tool-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {DOODLE_BRUSH_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    aria-label={`Brush size ${sz}`}
                    className={`doodle-tool-btn ${!activeStamp && brushSize === sz ? 'active' : ''}`}
                    onClick={() => {
                      setActiveStamp(null);
                      setBrushSize(sz);
                    }}
                  >
                    <span
                      className="doodle-size-dot"
                      style={{ width: Math.max(5, Math.round(sz * 0.9)), height: Math.max(5, Math.round(sz * 0.9)) }}
                    />
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="doodle-paper-btn"
                onClick={handleCyclePaper}
              >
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
                  disabled={history.length === 0}
                  onClick={() => {
                    const last = history[history.length - 1];
                    if (last === 'stamp') setStamps((prev) => prev.slice(0, -1));
                    else if (last === 'stroke') setStrokes((prev) => prev.slice(0, -1));
                    setHistory((prev) => prev.slice(0, -1));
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
                    setStrokes([]);
                    setStamps([]);
                    setHistory([]);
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
        <section className="card" style={{ gap: 12 }}>
          <div className="card-header" style={{ alignItems: 'center' }}>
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
                <span>Favorites ({doodles.filter((d) => d.is_favorite).length})</span>
              </button>
            </div>

            <button
              type="button"
              className="record-pill-btn inline-icon"
              style={{ gap: 4, minHeight: 34, padding: '0 11px', fontSize: 12 }}
              onClick={() => setTab('draw')}
            >
              <PenTool size={12} strokeWidth={2.2} aria-hidden="true" />
              <span>Reply</span>
            </button>
          </div>

          {!activeDoodle ? (
            <p className="helper-text" style={{ textAlign: 'center', padding: '24px 0' }}>
              {filterFavs
                ? 'No starred doodles yet — tap the star on any note to keep it forever.'
                : 'No doodles yet — leave the first sketch or sticky note!'}
            </p>
          ) : (
            <>
              <div className="doodle-sticky-wrap">
                <span className="doodle-washi-tape" aria-hidden="true" />
                <div className="doodle-canvas-frame doodle-board-hero">
                  <DoodleCanvas payload={activePayload} className="doodle-canvas-el" />
                </div>
              </div>

              <div className="card-header" style={{ alignItems: 'center' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>
                    {activeDoodle.author_id === myProfile.id
                      ? myProfile.display_name
                      : partnerProfile?.display_name ?? 'Partner'}
                  </div>
                  <div className="helper-text">
                    {new Date(activeDoodle.created_at).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                    {activeDoodle.is_favorite ? ' · Starred (kept)' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  className={`room-view-toggle inline-icon ${activeDoodle.is_favorite ? 'fav-active-btn' : ''}`}
                  style={{ gap: 4 }}
                  disabled={busyAction}
                  onClick={() => void handleToggleFav()}
                >
                  <Star
                    size={13}
                    fill={activeDoodle.is_favorite ? 'currentColor' : 'none'}
                    aria-hidden="true"
                  />
                  <span>{activeDoodle.is_favorite ? 'Saved' : 'Star'}</span>
                </button>
              </div>

              {activePayload.note && (
                <div className="doodle-note-caption">{activePayload.note}</div>
              )}

              <div className="btn-row">
                <button
                  type="button"
                  className="btn btn-secondary inline-icon"
                  style={{ justifyContent: 'center' }}
                  disabled={busyAction}
                  onClick={() => void handleSavePng()}
                >
                  <Download size={15} strokeWidth={2.1} aria-hidden="true" />
                  <span>Save to iPhone</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary inline-icon"
                  style={{ justifyContent: 'center', color: 'var(--danger)' }}
                  disabled={busyAction}
                  onClick={() => void handleDelete()}
                >
                  <Trash2 size={15} strokeWidth={2.1} aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </div>

              {filteredDoodles.length > 1 && (
                <div className="doodle-thumb-strip" role="listbox" aria-label="Saved doodles">
                  {filteredDoodles.map((row) => {
                    const p = decryptedMap[`${row.id}:${row.payload_iv}`] ?? {
                      v: 1 as const,
                      paper: 'linen' as const,
                      strokes: [],
                    };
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
        </section>
      )}
    </IosSheet>
  );
}
