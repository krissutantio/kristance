import { useRef, useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { fireCozyConfetti } from '../lib/confetti';
import { playCozyChime, playCozyPop } from '../lib/cozyAudio';
import { saveBlobToDevice } from '../lib/media';
import {
  getPlushieOutfit,
  getRoomThemeInfo,
  getTimeOfDayBucket,
  type PlushieId,
  type TimeOfDayBucket,
} from '../lib/petLogic';
import { renderPolaroidPngBlob } from '../lib/plushiePolaroid';
import {
  GROUP_PHOTO_SLOTS,
  clampGroupPhotoCoords,
  type GroupPhotoSlot,
} from '../lib/plushieRoom';
import { formatError, type PetStateRow, type Profile } from '../lib/supabase';
import { getLocalDateString } from '../lib/timeline';
import { IosSheet } from './IosSheet';
import { ModalHeader } from './ModalHeader';
import { PlushieArt, SuitcaseArt } from './PlushieArt';

interface PlushieGroupPhotoModalProps {
  petState: PetStateRow;
  profile: Profile;
  partner: Profile | null;
  sleeping: boolean;
  packingStage: 0 | 1 | 2 | 3;
  shelfPhotoUrl?: string | null;
  onClose: () => void;
  onSaved?: (msg: string) => void;
}

function photoSky(tod: TimeOfDayBucket, sleeping: boolean): { top: string; bot: string } {
  if (sleeping || tod === 'night') return { top: '#1E2744', bot: '#3A4670' };
  if (tod === 'morning') return { top: '#9AD0EC', bot: '#FCE4B8' };
  if (tod === 'evening') return { top: '#E99B87', bot: '#F8D49B' };
  return { top: '#8EC5EA', bot: '#D7EDF9' };
}

export function PlushieGroupPhotoModal({
  petState,
  profile,
  partner,
  sleeping,
  packingStage,
  shelfPhotoUrl,
  onClose,
  onSaved,
}: PlushieGroupPhotoModalProps) {
  const defaultCaption = `${profile.display_name} & ${partner?.display_name ?? 'Partner'}'s Crew`;
  const [caption, setCaption] = useState(defaultCaption);
  const [slots, setSlots] = useState<GroupPhotoSlot[]>(() =>
    GROUP_PHOTO_SLOTS.map((s) => ({ ...s })),
  );
  const [draggingId, setDraggingId] = useState<PlushieId | null>(null);
  const [hasCustomPose, setHasCustomPose] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    id: PlushieId;
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const clientToSvg = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const el = svgRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * 360,
      y: ((clientY - rect.top) / rect.height) * 272,
    };
  };

  const handleKidPointerDown = (slot: GroupPhotoSlot, e: React.PointerEvent<SVGGElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const pt = clientToSvg(e.clientX, e.clientY);
    if (!pt) return;
    e.stopPropagation();
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture failure on synthetic pointers
    }
    dragRef.current = {
      id: slot.id,
      pointerId: e.pointerId,
      offsetX: slot.x - pt.x,
      offsetY: slot.y - pt.y,
    };
    setDraggingId(slot.id);
    setHasCustomPose(true);
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const pt = clientToSvg(e.clientX, e.clientY);
    if (!pt) return;
    const nextPos = clampGroupPhotoCoords(pt.x + drag.offsetX, pt.y + drag.offsetY);
    setSlots((prev) =>
      prev.map((s) => (s.id === drag.id ? { ...s, x: nextPos.x, y: nextPos.y } : s)),
    );
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDraggingId(null);
    playCozyPop();
  };

  const handleResetPose = () => {
    setSlots(GROUP_PHOTO_SLOTS.map((s) => ({ ...s })));
    setHasCustomPose(false);
    playCozyPop();
  };

  const sortedSlots = [...slots].sort((a, b) => {
    if (a.id === draggingId) return 1;
    if (b.id === draggingId) return -1;
    return a.y - b.y;
  });

  const theme = getRoomThemeInfo(petState.room_theme);
  const activeDecor = new Set(petState.room_decor ?? ['fairy_lights', 'cozy_rug']);
  const tod = getTimeOfDayBucket(new Date().getHours());
  const sky = photoSky(tod, sleeping);
  const isDarkTheme =
    theme.id === 'starlight_attic' ||
    theme.id === 'midnight_observatory' ||
    theme.id === 'rainy_cabin' ||
    sleeping;
  const isRainyCabin = theme.id === 'rainy_cabin';
  const formattedDate = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const subCaption = `${theme.label} · ${formattedDate}`;

  const handleSave = async () => {
    const svgEl = svgRef.current;
    if (!svgEl || saving) return;
    setError(null);
    setSaving(true);
    try {
      const pngBlob = await renderPolaroidPngBlob({
        svgElement: svgEl,
        caption,
        subCaption,
      });
      const dateStr = getLocalDateString();
      const outcome = await saveBlobToDevice(pngBlob, `kristance-crew-${dateStr}.png`);
      if (outcome !== 'cancelled') {
        playCozyChime();
        fireCozyConfetti();
        onSaved?.('Group photo Polaroid ready to save!');
      }
    } catch (err) {
      setError(formatError(err, 'Could not export group photo.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <IosSheet
      ariaLabel="10-kid group photo"
      onClose={onClose}
      header={
        <ModalHeader
          title="Group Photo"
          subtitle="All 10 kids in their current outfits"
          leftLabel="Done"
          leftIcon="close"
          onLeftClick={onClose}
        />
      }
    >
      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      <div className="group-photo-polaroid">
        <div className="group-photo-stage" data-no-edge-swipe="true">
          <svg
            ref={svgRef}
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 360 272"
            width="360"
            height="272"
            style={{ width: '100%', height: 'auto', display: 'block' }}
            role="img"
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Portrait of all 10 plushies in the room"
          >
            <defs>
              <linearGradient id="gpWall" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={theme.palette.wallTop} />
                <stop offset="100%" stopColor={theme.palette.wallBot} />
              </linearGradient>
              <linearGradient id="gpFloor" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={theme.palette.floorTop} />
                <stop offset="100%" stopColor={theme.palette.floorBot} />
              </linearGradient>
              <linearGradient id="gpSky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={sky.top} />
                <stop offset="100%" stopColor={sky.bot} />
              </linearGradient>
              <clipPath id="gp-shelf-polaroid-clip">
                <rect x="46.5" y="5.5" width="15" height="15" rx="1" />
              </clipPath>
            </defs>

            <rect x="0" y="0" width="360" height="163" fill="url(#gpWall)" />
            <rect x="0" y="163" width="360" height="109" fill="url(#gpFloor)" />
            <rect x="0" y="159" width="360" height="7" fill={theme.palette.benchEdge} opacity="0.28" />

            <g transform="translate(136, 26)">
              <rect
                x="0"
                y="0"
                width="88"
                height="68"
                rx="10"
                fill="url(#gpSky)"
                stroke={isDarkTheme ? '#7B7487' : '#CBB4A2'}
                strokeWidth="4"
              />
              {tod === 'night' || sleeping ? (
                <g>
                  <circle cx="62" cy="21" r="8" fill="#FBE8A6" />
                  <circle cx="66" cy="18" r="7" fill={sky.top} />
                  <circle cx="22" cy="19" r="1.5" fill="#FFFFFF" opacity="0.85" />
                  <circle cx="38" cy="14" r="1.2" fill="#FFFFFF" opacity="0.7" />
                  <circle cx="28" cy="42" r="1.1" fill="#FFFFFF" opacity="0.65" />
                </g>
              ) : (
                <g>
                  <circle
                    cx={tod === 'morning' ? 24 : tod === 'evening' ? 62 : 44}
                    cy={tod === 'evening' ? 42 : 22}
                    r={tod === 'evening' ? 10 : 8.5}
                    fill={tod === 'evening' ? '#FFE29A' : '#FFF1B8'}
                  />
                  <ellipse cx="32" cy="46" rx="13" ry="5.5" fill="#FFFFFF" opacity="0.65" />
                  <ellipse cx="44" cy="42" rx="9.5" ry="5.5" fill="#FFFFFF" opacity="0.65" />
                </g>
              )}
              <line x1="44" y1="2" x2="44" y2="66" stroke={isDarkTheme ? '#7B7487' : '#CBB4A2'} strokeWidth="2.5" />
              <line x1="2" y1="35" x2="86" y2="35" stroke={isDarkTheme ? '#7B7487' : '#CBB4A2'} strokeWidth="2.5" />
              {isRainyCabin && !sleeping && (
                <g stroke="#DCE8F2" strokeWidth="1.2" strokeLinecap="round" opacity="0.65">
                  <line x1="16" y1="10" x2="11" y2="24" />
                  <line x1="34" y1="18" x2="29" y2="32" />
                  <line x1="58" y1="12" x2="53" y2="26" />
                  <line x1="74" y1="20" x2="69" y2="34" />
                  <line x1="22" y1="44" x2="17" y2="58" />
                  <line x1="64" y1="42" x2="59" y2="56" />
                </g>
              )}
              <rect x="-5" y="66" width="98" height="6" rx="3" fill={isDarkTheme ? '#6B6275' : '#DEC8B6'} />
            </g>

            {activeDecor.has('cookie_jar') && (
              <g transform="translate(194, 70)">
                <rect x="2" y="6" width="18" height="17" rx="5" fill="rgba(255,255,255,0.72)" stroke="#CBB4A2" strokeWidth="1.2" />
                <circle cx="8" cy="18" r="3.4" fill="#C99259" />
                <circle cx="14" cy="17" r="3.4" fill="#B87E45" />
                <circle cx="11" cy="13" r="3.2" fill="#D49F66" />
                <rect x="4" y="2" width="14" height="4" rx="2" fill="#D98B7C" />
                <circle cx="11" cy="1" r="1.8" fill="#B6695B" />
              </g>
            )}

            {activeDecor.has('window_curtains') && (
              <g>
                <path d="M126 22 L147 22 L143 66 Q137 68 132 66 L124 100 L120 100 Z" fill={isDarkTheme ? '#6A657A' : '#F6ECE2'} stroke={isDarkTheme ? '#504A60' : '#D5C2B2'} strokeWidth="1.2" />
                <path d="M234 22 L213 22 L217 66 Q223 68 228 66 L236 100 L240 100 Z" fill={isDarkTheme ? '#6A657A' : '#F6ECE2'} stroke={isDarkTheme ? '#504A60' : '#D5C2B2'} strokeWidth="1.2" />
                <rect x="122" y="64" width="17" height="3.5" rx="1.75" fill="#E3B34C" />
                <rect x="221" y="64" width="17" height="3.5" rx="1.75" fill="#E3B34C" />
              </g>
            )}

            {activeDecor.has('wall_garland') && (
              <g>
                <path d="M0 18 Q62 34 124 20" fill="none" stroke={isDarkTheme ? '#8E8398' : '#A9927E'} strokeWidth="1.2" />
                <polygon points="14,22 28,24 20,37" fill="#F2B8C2" />
                <polygon points="36,26 50,27 42,40" fill="#F7E1A0" />
                <polygon points="58,28 72,27 65,41" fill="#A9CDB7" />
                <polygon points="80,26 94,24 88,38" fill="#B6CEE8" />
                <path d="M236 20 Q298 34 360 18" fill="none" stroke={isDarkTheme ? '#8E8398' : '#A9927E'} strokeWidth="1.2" />
                <polygon points="266,24 280,26 272,39" fill="#B6CEE8" />
                <polygon points="288,27 302,28 295,41" fill="#F2B8C2" />
                <polygon points="310,27 324,25 318,39" fill="#F7E1A0" />
                <polygon points="332,23 346,20 340,34" fill="#A9CDB7" />
              </g>
            )}

            {activeDecor.has('hanging_ivy') && (
              <g transform="translate(58, 0)">
                <line x1="16" y1="0" x2="8" y2="28" stroke="#A9927E" strokeWidth="1.3" />
                <line x1="16" y1="0" x2="24" y2="28" stroke="#A9927E" strokeWidth="1.3" />
                <rect x="4" y="28" width="24" height="14" rx="5" fill="#F5EDE4" stroke="#CEB9A6" strokeWidth="1.2" />
                <circle cx="8" cy="44" r="4.5" fill="#6A9A6E" />
                <circle cx="14" cy="52" r="4" fill="#528258" />
                <circle cx="24" cy="45" r="4.2" fill="#7AAE7E" />
                <circle cx="21" cy="55" r="3.6" fill="#528258" />
                <circle cx="7" cy="59" r="3.4" fill="#7AAE7E" />
              </g>
            )}

            {activeDecor.has('moon_lamp') && (
              <g transform="translate(94, 48)">
                <circle cx="14" cy="14" r="18" fill="#FFE6A3" opacity={isDarkTheme ? 0.28 : 0.16} />
                <circle cx="14" cy="14" r="11" fill="#FBE29A" />
                <circle cx="18.5" cy="11.5" r="9.5" fill={theme.palette.wallTop} />
              </g>
            )}

            {activeDecor.has('mini_fireplace') && (
              <g transform="translate(314, 114)">
                <rect x="14" y="0" width="8" height="22" fill="#3C373A" />
                <rect x="2" y="18" width="34" height="32" rx="6" fill="#464044" stroke="#2D282C" strokeWidth="1.5" />
                <rect x="7" y="24" width="24" height="18" rx="4" fill="#2A2120" stroke="#D1A943" strokeWidth="1.2" />
                <path d="M13 40 Q19 26 25 40 Z" fill="#F29E4C" />
                <path d="M16 40 Q19 31 22 40 Z" fill="#FFE08C" />
                <rect x="0" y="50" width="38" height="4" rx="2" fill="#342E32" />
              </g>
            )}

            {activeDecor.has('bookshelf') && (
              <g transform="translate(246, 30)">
                <rect x="0" y="26" width="74" height="6" rx="3" fill="#B68B6B" />
                <rect x="8" y="10" width="8" height="16" rx="1.5" fill="#D66E63" />
                <rect x="17" y="6" width="7" height="20" rx="1.5" fill="#5F8D6E" />
                <rect x="25" y="12" width="9" height="14" rx="1.5" fill="#E3AA4B" />
                <rect x="44" y="3" width="20" height="23" rx="2" fill="#FFFFFF" stroke="#E0D2C5" strokeWidth="1" />
                {shelfPhotoUrl ? (
                  <image
                    href={shelfPhotoUrl}
                    x="46.5"
                    y="5.5"
                    width="15"
                    height="15"
                    preserveAspectRatio="xMidYMid slice"
                    clipPath="url(#gp-shelf-polaroid-clip)"
                  />
                ) : (
                  <rect x="47" y="6" width="14" height="14" rx="1" fill="#F2CFC6" />
                )}
              </g>
            )}

            {activeDecor.has('record_player') && (
              <g transform="translate(242, 78)">
                <rect x="0" y="22" width="68" height="7" rx="3" fill="#B88E6F" />
                <rect x="9" y="8" width="50" height="14" rx="3.5" fill="#E7C8B5" stroke="#B68B6B" strokeWidth="1.5" />
                <ellipse cx="28" cy="11" rx="13" ry="4.5" fill="#2A2422" />
                <ellipse cx="28" cy="11" rx="3.5" ry="1.4" fill="#D66E63" />
                <line x1="48" y1="9" x2="38" y2="12" stroke="#6F564A" strokeWidth="1.4" strokeLinecap="round" />
                <circle cx="51" cy="16" r="2.2" fill="#6F564A" />
              </g>
            )}

            {activeDecor.has('potted_plant') && (
              <g transform="translate(26, 56)">
                <line x1="15" y1="64" x2="10" y2="104" stroke="#9E7454" strokeWidth="3.2" strokeLinecap="round" />
                <line x1="41" y1="64" x2="46" y2="104" stroke="#9E7454" strokeWidth="3.2" strokeLinecap="round" />
                <path d="M26 37 C22 18 12 8 6 12 C4 20 14 31 24 37 Z" fill="#528258" />
                <path d="M27 37 C24 14 24 4 32 5 C37 12 34 25 29 37 Z" fill="#6A9A6E" />
                <path d="M30 37 C36 18 46 9 52 14 C53 23 43 32 32 37 Z" fill="#528258" />
                <path d="M12 38 L44 38 L40 62 L16 62 Z" fill="#C97E67" />
                <rect x="10" y="35" width="36" height="6" rx="2.5" fill="#B56A54" />
                <rect x="10" y="60" width="36" height="5" rx="2" fill="#B88E6F" />
              </g>
            )}

            {activeDecor.has('fairy_lights') && (
              <g>
                <path
                  d="M0 10 Q90 32 180 12 Q270 32 360 10"
                  fill="none"
                  stroke={isDarkTheme ? '#8E8398' : '#A9927E'}
                  strokeWidth="1.5"
                />
                {[
                  [38, 20],
                  [82, 24],
                  [130, 21],
                  [180, 14],
                  [230, 21],
                  [278, 24],
                  [322, 20],
                ].map(([cx, cy], idx) => (
                  <g key={idx}>
                    <circle cx={cx} cy={cy} r="7" fill="#FFE08C" opacity={isDarkTheme ? 0.36 : 0.25} />
                    <circle cx={cx} cy={cy} r="3.4" fill="#FFF0B8" />
                  </g>
                ))}
              </g>
            )}

            {/* Couch */}
            <rect
              x="28"
              y="134"
              width="304"
              height="42"
              rx="14"
              fill={theme.palette.bench}
              stroke={theme.palette.benchEdge}
              strokeWidth="2"
            />
            <rect
              x="22"
              y="158"
              width="316"
              height="18"
              rx="8"
              fill={theme.palette.bench}
              stroke={theme.palette.benchEdge}
              strokeWidth="2"
            />

            {activeDecor.has('cozy_rug') && (
              <g>
                <ellipse cx="180" cy="226" rx="152" ry="30" fill={theme.palette.rugRim} />
                <ellipse cx="180" cy="226" rx="142" ry="23" fill={theme.palette.rug} />
              </g>
            )}

            {activeDecor.has('floor_pillows') && (
              <g transform="translate(8, 192)">
                <rect x="2" y="14" width="36" height="16" rx="8" fill="#8FB19D" stroke="#6E927D" strokeWidth="1.2" />
                <rect x="6" y="3" width="30" height="14" rx="7" fill="#F2B8C2" stroke="#D18E9B" strokeWidth="1.2" />
              </g>
            )}

            {activeDecor.has('beanbag') && (
              <g transform="translate(292, 184)">
                <ellipse cx="30" cy="30" rx="28" ry="18" fill={isDarkTheme ? '#6A5B82' : '#D99E8B'} stroke={isDarkTheme ? '#4F4265' : '#B97E6B'} strokeWidth="1.5" />
                <path d="M12 24 Q30 14 48 24" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" strokeLinecap="round" />
              </g>
            )}

            {activeDecor.has('tea_table') && (
              <g transform="translate(138, 207)">
                <line x1="22" y1="21" x2="19" y2="28" stroke="#8F6748" strokeWidth="3.2" strokeLinecap="round" />
                <line x1="62" y1="21" x2="65" y2="28" stroke="#8F6748" strokeWidth="3.2" strokeLinecap="round" />
                <ellipse cx="42" cy="20" rx="34" ry="7.2" fill="#B58B69" />
                <ellipse cx="42" cy="17" rx="34" ry="6.8" fill="#CFA581" />
                <rect x="26" y="9" width="10" height="8.5" rx="2.2" fill="#FFFFFF" stroke="#E0CFC1" strokeWidth="1" />
                <rect x="48" y="9" width="10" height="8.5" rx="2.2" fill="#F2CFC6" stroke="#D39D92" strokeWidth="1" />
              </g>
            )}

            {/* All 10 kids lined up (draggable to pose!) in their real outfits */}
            {sortedSlots.map((slot) => {
              const isDragging = draggingId === slot.id;
              return (
                <g
                  key={slot.id}
                  className={`group-photo-kid ${isDragging ? 'is-dragging' : ''}`}
                  transform={`translate(${slot.x - slot.size / 2}, ${slot.y - slot.size - (isDragging ? 4 : 0)})`}
                  onPointerDown={(e) => handleKidPointerDown(slot, e)}
                >
                  <PlushieArt
                    id={slot.id}
                    size={slot.size}
                    sleeping={sleeping}
                    outfitId={getPlushieOutfit(petState, slot.id)}
                  />
                </g>
              );
            })}

            {packingStage > 0 && (
              <g transform="translate(306, 178) scale(0.68)">
                <SuitcaseArt stage={packingStage as 1 | 2 | 3} />
              </g>
            )}

            {sleeping && (
              <rect x="0" y="0" width="360" height="272" fill="#121629" opacity="0.22" />
            )}
          </svg>
        </div>

        <div className="group-photo-chin">
          <div className="group-photo-caption">{caption.trim() || defaultCaption}</div>
          <div className="group-photo-sub">{subCaption}</div>
        </div>
      </div>

      <section className="card" style={{ gap: 12 }}>
        <div className="group-photo-pose-bar">
          <span className="helper-text">Drag any kid above to pose them</span>
          {hasCustomPose && (
            <button
              type="button"
              className="map-action-pill"
              onClick={handleResetPose}
            >
              <RotateCcw size={12} strokeWidth={2.3} aria-hidden="true" />
              <span>Reset Pose</span>
            </button>
          )}
        </div>

        <label className="field-label">
          Polaroid caption
          <input
            type="text"
            className="text-input-plain"
            maxLength={48}
            placeholder={defaultCaption}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
          />
        </label>

        <button
          type="button"
          className="btn btn-primary btn-full"
          disabled={saving}
          onClick={() => void handleSave()}
        >
          <Download size={16} strokeWidth={2.2} aria-hidden="true" />
          <span>{saving ? 'Rendering Polaroid...' : 'Save Polaroid to iPhone'}</span>
        </button>
      </section>
    </IosSheet>
  );
}
