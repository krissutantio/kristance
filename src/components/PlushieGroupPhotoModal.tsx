import { useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { fireCozyConfetti } from '../lib/confetti';
import { playCozyChime } from '../lib/cozyAudio';
import { saveBlobToDevice } from '../lib/media';
import {
  getPlushieOutfit,
  getRoomThemeInfo,
  getTimeOfDayBucket,
  type TimeOfDayBucket,
} from '../lib/petLogic';
import { renderPolaroidPngBlob } from '../lib/plushiePolaroid';
import { GROUP_PHOTO_SLOTS } from '../lib/plushieRoom';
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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const theme = getRoomThemeInfo(petState.room_theme);
  const activeDecor = new Set(petState.room_decor ?? ['fairy_lights', 'cozy_rug']);
  const tod = getTimeOfDayBucket(new Date().getHours());
  const sky = photoSky(tod, sleeping);
  const isDarkTheme = theme.id === 'starlight_attic' || sleeping;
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
        <div className="group-photo-stage">
          <svg
            ref={svgRef}
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 360 272"
            width="360"
            height="272"
            style={{ width: '100%', height: 'auto', display: 'block' }}
            role="img"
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
              <rect x="-5" y="66" width="98" height="6" rx="3" fill={isDarkTheme ? '#6B6275' : '#DEC8B6'} />
            </g>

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

            {/* All 10 kids lined up cleanly in their real outfits */}
            {GROUP_PHOTO_SLOTS.map((slot) => (
              <g
                key={slot.id}
                transform={`translate(${slot.x - slot.size / 2}, ${slot.y - slot.size})`}
              >
                <PlushieArt
                  id={slot.id}
                  size={slot.size}
                  sleeping={sleeping}
                  outfitId={getPlushieOutfit(petState, slot.id)}
                />
              </g>
            ))}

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
