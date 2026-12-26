import type { PlushieId } from '../lib/petLogic';

interface PlushieArtProps {
  id: PlushieId;
  size?: number;
  sleeping?: boolean;
  outfitId?: string;
}

function Eyes({
  leftX,
  rightX,
  y,
  r = 3.2,
  color = '#241E1C',
  sleeping = false,
  strokeColor,
}: {
  leftX: number;
  rightX: number;
  y: number;
  r?: number;
  color?: string;
  sleeping?: boolean;
  strokeColor?: string;
}) {
  if (sleeping) {
    const stroke = strokeColor ?? color;
    return (
      <g fill="none" stroke={stroke} strokeWidth="2.4" strokeLinecap="round">
        <path d={`M${leftX - r * 1.2} ${y} Q${leftX} ${y + r * 1.1} ${leftX + r * 1.2} ${y}`} />
        <path d={`M${rightX - r * 1.2} ${y} Q${rightX} ${y + r * 1.1} ${rightX + r * 1.2} ${y}`} />
      </g>
    );
  }
  return (
    <g fill={color}>
      <circle cx={leftX} cy={y} r={r} />
      <circle cx={rightX} cy={y} r={r} />
      <circle cx={leftX - r * 0.3} cy={y - r * 0.3} r={r * 0.28} fill="#FFFFFF" opacity="0.8" />
      <circle cx={rightX - r * 0.3} cy={y - r * 0.3} r={r * 0.28} fill="#FFFFFF" opacity="0.8" />
    </g>
  );
}

interface PlushieAnchor {
  headX: number;
  headTopY: number;
  eyeY: number;
  eyeSpread: number;
  neckX: number;
  neckY: number;
  bowScale?: number;
}

const PLUSHIE_ANCHORS: Record<PlushieId, PlushieAnchor> = {
  rogers: { headX: 60, headTopY: 26, eyeY: 46, eyeSpread: 1.05, neckX: 60, neckY: 71 },
  ellie: { headX: 60, headTopY: 32, eyeY: 58, eyeSpread: 1.35, neckX: 60, neckY: 88, bowScale: 0.9 },
  chubs: { headX: 55, headTopY: 28, eyeY: 47, eyeSpread: 0.9, neckX: 55, neckY: 72 },
  snowy: { headX: 60, headTopY: 31, eyeY: 49, eyeSpread: 1.0, neckX: 60, neckY: 72 },
  miffy: { headX: 60, headTopY: 32, eyeY: 53, eyeSpread: 1.05, neckX: 60, neckY: 74 },
  ella: { headX: 60, headTopY: 27, eyeY: 46, eyeSpread: 1.0, neckX: 60, neckY: 75 },
  charles: { headX: 60, headTopY: 27, eyeY: 49, eyeSpread: 1.05, neckX: 60, neckY: 72 },
  pammy: { headX: 60, headTopY: 30, eyeY: 55, eyeSpread: 1.1, neckX: 60, neckY: 75 },
  lanabelle: { headX: 60, headTopY: 28, eyeY: 48, eyeSpread: 0.95, neckX: 60, neckY: 72 },
  bows: { headX: 60, headTopY: 29, eyeY: 79, eyeSpread: 1.25, neckX: 60, neckY: 96, bowScale: 0.85 },
};

function OutfitOverlay({ outfitId, anchor }: { outfitId?: string; anchor: PlushieAnchor }) {
  if (!outfitId || outfitId === 'none') return null;
  const { headX, headTopY, eyeY, eyeSpread, neckX, neckY, bowScale = 1 } = anchor;

  switch (outfitId) {
    case 'bow_tie':
      return (
        <g transform={`translate(${neckX}, ${neckY}) scale(${bowScale})`}>
          <path d="M0 0 L-12 -6 L-12 6 Z" fill="#D96E6C" />
          <path d="M0 0 L12 -6 L12 6 Z" fill="#D96E6C" />
          <circle cx="0" cy="0" r="4" fill="#F29B96" />
        </g>
      );
    case 'beanie':
      return (
        <g transform={`translate(${headX}, ${headTopY})`}>
          <path d="M-20 10 C-20 -10 20 -10 20 10 Z" fill="#C97E67" />
          <rect x="-22" y="6" width="44" height="9" rx="4.5" fill="#B26751" />
          <circle cx="0" cy="-9" r="5" fill="#F4E2D5" />
        </g>
      );
    case 'sunglasses':
      return (
        <g transform={`translate(${headX}, ${eyeY}) scale(${eyeSpread}, 1)`}>
          <rect x="-22" y="-6" width="18" height="12" rx="4" fill="#2A2422" />
          <rect x="4" y="-6" width="18" height="12" rx="4" fill="#2A2422" />
          <line x1="-4" y1="-1" x2="4" y2="-1" stroke="#2A2422" strokeWidth="2.5" />
          <line x1="-18" y1="-2" x2="-13" y2="2" stroke="#FFFFFF" strokeWidth="1.6" opacity="0.45" />
          <line x1="8" y1="-2" x2="13" y2="2" stroke="#FFFFFF" strokeWidth="1.6" opacity="0.45" />
        </g>
      );
    case 'flower_crown':
      return (
        <g transform={`translate(${headX}, ${headTopY + 4})`}>
          <path d="M-22 6 Q0 -4 22 6" fill="none" stroke="#6E9969" strokeWidth="3" strokeLinecap="round" />
          <circle cx="-14" cy="2" r="5" fill="#F7C7CE" />
          <circle cx="0" cy="-2" r="5.5" fill="#FBE498" />
          <circle cx="14" cy="2" r="5" fill="#F7C7CE" />
          <circle cx="-14" cy="2" r="2" fill="#E89D45" />
          <circle cx="0" cy="-2" r="2.2" fill="#E89D45" />
          <circle cx="14" cy="2" r="2" fill="#E89D45" />
        </g>
      );
    case 'scarf':
      return (
        <g transform={`translate(${neckX}, ${neckY - 2}) scale(${bowScale})`}>
          <path d="M-22 0 Q0 8 22 0 L20 10 Q0 16 -20 10 Z" fill="#6F9A8A" />
          <rect x="6" y="7" width="10" height="15" rx="4" fill="#5D8576" />
          <line x1="6" y1="14" x2="16" y2="14" stroke="#E4EEEA" strokeWidth="2" />
        </g>
      );
    case 'party_hat':
      return (
        <g transform={`translate(${headX}, ${headTopY + 2})`}>
          <polygon points="-13,10 0,-18 13,10" fill="#E2877B" />
          <line x1="-8" y1="1" x2="7" y2="-4" stroke="#F8E2A2" strokeWidth="2.5" />
          <circle cx="0" cy="-19" r="4.5" fill="#F8E2A2" />
        </g>
      );
    case 'chef_hat':
      return (
        <g transform={`translate(${headX}, ${headTopY + 2})`}>
          <circle cx="-10" cy="-4" r="9" fill="#FFFFFF" stroke="#E8DED5" strokeWidth="1.5" />
          <circle cx="0" cy="-8" r="10" fill="#FFFFFF" stroke="#E8DED5" strokeWidth="1.5" />
          <circle cx="10" cy="-4" r="9" fill="#FFFFFF" stroke="#E8DED5" strokeWidth="1.5" />
          <rect x="-16" y="0" width="32" height="11" rx="3" fill="#FFFFFF" stroke="#E8DED5" strokeWidth="1.5" />
        </g>
      );
    case 'beret':
      return (
        <g transform={`translate(${headX - 4}, ${headTopY + 2}) rotate(-10)`}>
          <ellipse cx="0" cy="4" rx="22" ry="9" fill="#9E4B52" />
          <circle cx="2" cy="-5" r="3" fill="#823A40" />
        </g>
      );
    case 'crown':
      return (
        <g transform={`translate(${headX}, ${headTopY + 2})`}>
          <polygon points="-16,10 -14,-6 -5,2 0,-10 5,2 14,-6 16,10" fill="#F2C14E" stroke="#C9962B" strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="0" cy="5" r="2" fill="#E06D65" />
        </g>
      );
    case 'headphones':
      return (
        <g transform={`translate(${headX}, ${eyeY}) scale(${eyeSpread}, 1)`}>
          <path d="M-26 0 C-26 -26 26 -26 26 0" fill="none" stroke="#5D534F" strokeWidth="4" strokeLinecap="round" />
          <rect x="-31" y="-7" width="10" height="16" rx="5" fill="#D66E63" />
          <rect x="21" y="-7" width="10" height="16" rx="5" fill="#D66E63" />
        </g>
      );
    case 'bucket_hat':
      return (
        <g transform={`translate(${headX}, ${headTopY + 4})`}>
          <path d="M-16 4 C-16 -10 16 -10 16 4 Z" fill="#8FB19D" />
          <ellipse cx="0" cy="5" rx="25" ry="6" fill="#7CA08B" />
        </g>
      );
    case 'sprout':
      return (
        <g transform={`translate(${headX}, ${headTopY + 2})`}>
          <path d="M0 4 Q-1 -6 1 -10" fill="none" stroke="#5E8F58" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M0 -8 C-10 -15 -16 -9 -10 -4 C-6 -2 -2 -4 0 -8 Z" fill="#7EC06E" />
          <path d="M1 -9 C11 -16 17 -9 11 -4 C7 -2 3 -4 1 -9 Z" fill="#6BB05D" />
        </g>
      );
    case 'bandana':
      return (
        <g transform={`translate(${neckX}, ${neckY - 2}) scale(${bowScale})`}>
          <path d="M-20 0 L20 0 L0 20 Z" fill="#D66E63" stroke="#B6554C" strokeWidth="1.2" strokeLinejoin="round" />
          <circle cx="-6" cy="5" r="1.4" fill="#FDF6F0" opacity="0.85" />
          <circle cx="5" cy="5" r="1.4" fill="#FDF6F0" opacity="0.85" />
          <circle cx="0" cy="11" r="1.4" fill="#FDF6F0" opacity="0.85" />
        </g>
      );
    case 'round_glasses':
      return (
        <g transform={`translate(${headX}, ${eyeY}) scale(${eyeSpread}, 1)`}>
          <circle cx="-12" cy="0" r="8.5" fill="rgba(255,255,255,0.18)" stroke="#C9962B" strokeWidth="2.2" />
          <circle cx="12" cy="0" r="8.5" fill="rgba(255,255,255,0.18)" stroke="#C9962B" strokeWidth="2.2" />
          <path d="M-3.5 0 Q0 -2.5 3.5 0" fill="none" stroke="#C9962B" strokeWidth="2" />
          <line x1="-16" y1="-3" x2="-13.5" y2="-5" stroke="#FFFFFF" strokeWidth="1.2" opacity="0.65" />
          <line x1="8" y1="-3" x2="10.5" y2="-5" stroke="#FFFFFF" strokeWidth="1.2" opacity="0.65" />
        </g>
      );
    case 'ribbon_bow':
      return (
        <g transform={`translate(${headX}, ${headTopY + 1})`}>
          <path d="M0 0 C-10 -12 -22 -10 -18 4 C-14 10 -4 5 0 0 Z" fill="#E98F9A" stroke="#C96B77" strokeWidth="1.2" />
          <path d="M0 0 C10 -12 22 -10 18 4 C14 10 4 5 0 0 Z" fill="#E98F9A" stroke="#C96B77" strokeWidth="1.2" />
          <path d="M-3 3 L-9 13 L-2 10 Z" fill="#D87B87" />
          <path d="M3 3 L9 13 L2 10 Z" fill="#D87B87" />
          <circle cx="0" cy="1" r="4.2" fill="#F5B2BA" />
        </g>
      );
    case 'heart_shades':
      return (
        <g transform={`translate(${headX}, ${eyeY}) scale(${eyeSpread}, 1)`}>
          <path d="M-12 7 C-19 2 -21 -5 -15.5 -6.5 C-13 -7 -12 -4.5 -12 -4.5 C-12 -4.5 -11 -7 -8.5 -6.5 C-3 -5 -5 2 -12 7 Z" fill="#D95E75" stroke="#A63F53" strokeWidth="1.2" />
          <path d="M12 7 C5 2 3 -5 8.5 -6.5 C11 -7 12 -4.5 12 -4.5 C12 -4.5 13 -7 15.5 -6.5 C21 -5 19 2 12 7 Z" fill="#D95E75" stroke="#A63F53" strokeWidth="1.2" />
          <line x1="-4" y1="-1" x2="4" y2="-1" stroke="#A63F53" strokeWidth="2.2" />
          <circle cx="-15" cy="-2" r="1.4" fill="#FFFFFF" opacity="0.7" />
          <circle cx="9" cy="-2" r="1.4" fill="#FFFFFF" opacity="0.7" />
        </g>
      );
    case 'earmuffs':
      return (
        <g transform={`translate(${headX}, ${eyeY}) scale(${eyeSpread}, 1)`}>
          <path d="M-24 -2 C-24 -28 24 -28 24 -2" fill="none" stroke="#B68B78" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="-25" cy="1" r="8.5" fill="#FBF2E9" stroke="#D8C2B0" strokeWidth="1.5" />
          <circle cx="25" cy="1" r="8.5" fill="#FBF2E9" stroke="#D8C2B0" strokeWidth="1.5" />
        </g>
      );
    case 'frog_hat':
      return (
        <g transform={`translate(${headX}, ${headTopY + 3})`}>
          <circle cx="-13" cy="-5" r="7" fill="#77B86A" stroke="#5A934E" strokeWidth="1.2" />
          <circle cx="13" cy="-5" r="7" fill="#77B86A" stroke="#5A934E" strokeWidth="1.2" />
          <circle cx="-13" cy="-6" r="3.6" fill="#FFFFFF" />
          <circle cx="13" cy="-6" r="3.6" fill="#FFFFFF" />
          <circle cx="-13" cy="-6" r="1.8" fill="#2A2422" />
          <circle cx="13" cy="-6" r="1.8" fill="#2A2422" />
          <path d="M-22 9 C-22 -8 22 -8 22 9 Z" fill="#77B86A" stroke="#5A934E" strokeWidth="1.2" />
          <circle cx="-15" cy="4" r="2.6" fill="#F29B9B" opacity="0.75" />
          <circle cx="15" cy="4" r="2.6" fill="#F29B9B" opacity="0.75" />
        </g>
      );
    case 'cat_beanie':
      return (
        <g transform={`translate(${headX}, ${headTopY + 2})`}>
          <polygon points="-19,4 -16,-13 -5,1" fill="#2E4268" />
          <polygon points="19,4 16,-13 5,1" fill="#2E4268" />
          <polygon points="-15,1 -14,-8 -8,0" fill="#F2B8C2" />
          <polygon points="15,1 14,-8 8,0" fill="#F2B8C2" />
          <path d="M-21 10 C-21 -8 21 -8 21 10 Z" fill="#2E4268" />
          <rect x="-23" y="6" width="46" height="8" rx="4" fill="#223252" />
        </g>
      );
    case 'sailor_collar':
      return (
        <g transform={`translate(${neckX}, ${neckY - 3}) scale(${bowScale})`}>
          <path d="M-23 0 L23 0 L19 13 L0 19 L-19 13 Z" fill="#23375A" stroke="#182742" strokeWidth="1" />
          <path d="M-19 9 L0 14.5 L19 9" fill="none" stroke="#FFFFFF" strokeWidth="1.6" />
          <polygon points="0,3 -7,0 0,9 7,0" fill="#D96E6C" />
        </g>
      );
    case 'boba_buddy':
      return (
        <g transform={`translate(${neckX + 24}, ${neckY + 4})`}>
          <line x1="2" y1="-16" x2="5" y2="-2" stroke="#D96E6C" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M-8 -4 L8 -4 L6 14 L-6 14 Z" fill="#E9CFB2" stroke="#B7926D" strokeWidth="1.2" />
          <path d="M-9 -4 C-9 -12 9 -12 9 -4 Z" fill="rgba(255,255,255,0.72)" stroke="#C9B9AA" strokeWidth="1" />
          <circle cx="-3" cy="11" r="1.6" fill="#3A2822" />
          <circle cx="0.5" cy="11.5" r="1.6" fill="#3A2822" />
          <circle cx="3.5" cy="10.5" r="1.6" fill="#3A2822" />
          <circle cx="-1.5" cy="8" r="1.5" fill="#3A2822" />
        </g>
      );
    case 'cowboy_hat':
      return (
        <g transform={`translate(${headX}, ${headTopY + 2})`}>
          <ellipse cx="0" cy="8" rx="30" ry="7" fill="#8C5B3A" stroke="#6E442A" strokeWidth="1.2" />
          <path d="M-15 6 L-12 -10 Q0 -4 12 -10 L15 6 Z" fill="#A06B46" stroke="#6E442A" strokeWidth="1.2" strokeLinejoin="round" />
          <rect x="-14.5" y="1" width="29" height="4.5" rx="1.5" fill="#E3B34C" />
        </g>
      );
    case 'straw_hat':
      return (
        <g transform={`translate(${headX}, ${headTopY + 4})`}>
          <ellipse cx="0" cy="6" rx="31" ry="7" fill="#EED39A" stroke="#C9A863" strokeWidth="1.2" />
          <path d="M-16 4 C-16 -10 16 -10 16 4 Z" fill="#F4DBA6" stroke="#C9A863" strokeWidth="1.2" />
          <rect x="-16" y="0" width="32" height="4.5" rx="2" fill="#D98B8B" />
        </g>
      );
    case 'witch_hat':
      return (
        <g transform={`translate(${headX}, ${headTopY + 3})`}>
          <ellipse cx="0" cy="8" rx="28" ry="6.5" fill="#383459" stroke="#24203C" strokeWidth="1.2" />
          <path d="M-15 6 C-12 -4 -2 -22 10 -24 C4 -16 10 -4 15 6 Z" fill="#46416E" stroke="#24203C" strokeWidth="1.2" strokeLinejoin="round" />
          <rect x="-14.5" y="2" width="29" height="4" rx="1.5" fill="#E8BF63" />
          <circle cx="0" cy="4" r="2.2" fill="#FFF3C4" />
        </g>
      );
    case 'angel_halo':
      return (
        <g transform={`translate(${headX}, ${headTopY - 12})`}>
          <ellipse cx="0" cy="0" rx="18" ry="5.5" fill="none" stroke="#FFE99E" strokeWidth="6" opacity="0.45" />
          <ellipse cx="0" cy="0" rx="18" ry="5.5" fill="none" stroke="#F2C14E" strokeWidth="3.2" />
        </g>
      );
    default:
      return null;
  }
}

export function PlushieArt({ id, size = 120, sleeping = false, outfitId }: PlushieArtProps) {
  let body: React.ReactNode = null;

  switch (id) {
    case 'rogers':
      // Grey & white raccoon with dark eye mask
      body = (
        <g>
          {/* Tail */}
          <ellipse cx="89" cy="86" rx="14" ry="8" transform="rotate(-22 89 86)" fill="#787B80" />
          <path d="M84 82 L90 92 M91 79 L97 89" stroke="#3F4247" strokeWidth="3.5" strokeLinecap="round" />
          {/* Body */}
          <ellipse cx="60" cy="84" rx="23" ry="20" fill="#7D8086" />
          <ellipse cx="60" cy="86" rx="15" ry="15" fill="#F4F4F5" />
          {/* Paws */}
          <ellipse cx="42" cy="97" rx="8" ry="6" fill="#46494E" />
          <ellipse cx="78" cy="97" rx="8" ry="6" fill="#46494E" />
          {/* Ears */}
          <circle cx="38" cy="30" r="10" fill="#7D8086" />
          <circle cx="38" cy="30" r="5" fill="#46494E" />
          <circle cx="82" cy="30" r="10" fill="#7D8086" />
          <circle cx="82" cy="30" r="5" fill="#46494E" />
          {/* Head */}
          <ellipse cx="60" cy="50" rx="27" ry="22" fill="#8D9096" />
          {/* Mask */}
          <ellipse cx="46" cy="46" rx="11" ry="8" transform="rotate(-10 46 46)" fill="#3F4247" />
          <ellipse cx="74" cy="46" rx="11" ry="8" transform="rotate(10 74 46)" fill="#3F4247" />
          {/* Muzzle */}
          <ellipse cx="60" cy="56" rx="15" ry="11" fill="#FAFAFB" />
          <ellipse cx="60" cy="52" rx="4.5" ry="3.2" fill="#2A2829" />
          <Eyes leftX={47} rightX={73} y={46} r={3.2} color="#1E1C1D" sleeping={sleeping} strokeColor="#F4F4F5" />
        </g>
      );
      break;

    case 'ellie':
      // Big cozy pastel-pink lying-down pig
      body = (
        <g>
          {/* Lying body */}
          <ellipse cx="60" cy="70" rx="42" ry="26" fill="#F6C5C4" />
          {/* Rosy front hooves */}
          <ellipse cx="26" cy="84" rx="10" ry="7" fill="#ED9C9D" />
          <ellipse cx="94" cy="84" rx="10" ry="7" fill="#ED9C9D" />
          {/* Head */}
          <ellipse cx="60" cy="60" rx="31" ry="25" fill="#F8CECD" />
          {/* Floppy ears */}
          <ellipse cx="34" cy="42" rx="10" ry="7" transform="rotate(-28 34 42)" fill="#F3B4B3" />
          <ellipse cx="86" cy="42" rx="10" ry="7" transform="rotate(28 86 42)" fill="#F3B4B3" />
          {/* Snout */}
          <ellipse cx="60" cy="75" rx="15" ry="10" fill="#F1A9A9" />
          <ellipse cx="55" cy="75" rx="2.2" ry="3" fill="#C97375" />
          <ellipse cx="65" cy="75" rx="2.2" ry="3" fill="#C97375" />
          <Eyes leftX={42} rightX={78} y={58} r={3.2} sleeping={sleeping} />
        </g>
      );
      break;

    case 'chubs':
      // Fluffy cream golden lying puppy
      body = (
        <g>
          {/* Wagging tail */}
          <ellipse cx="96" cy="66" rx="11" ry="6" transform="rotate(-38 96 66)" fill="#F0DFBA" />
          {/* Lying body */}
          <ellipse cx="64" cy="78" rx="32" ry="19" fill="#F3E6CA" />
          {/* Fluffy front paws */}
          <ellipse cx="39" cy="92" rx="11" ry="7" fill="#F7ECD6" />
          <ellipse cx="75" cy="92" rx="11" ry="7" fill="#F7ECD6" />
          {/* Head */}
          <ellipse cx="55" cy="52" rx="24" ry="22" fill="#F7ECD6" />
          {/* Floppy ears */}
          <ellipse cx="32" cy="58" rx="9" ry="16" transform="rotate(14 32 58)" fill="#EAD8B2" />
          <ellipse cx="78" cy="58" rx="9" ry="16" transform="rotate(-14 78 58)" fill="#EAD8B2" />
          {/* Muzzle */}
          <ellipse cx="55" cy="59" rx="12" ry="9" fill="#FDF7EB" />
          <ellipse cx="55" cy="56" rx="4.5" ry="3.2" fill="#3D2B22" />
          <path d="M55 59 L55 63 M50 63 Q55 67 60 63" fill="none" stroke="#3D2B22" strokeWidth="1.6" strokeLinecap="round" />
          <Eyes leftX={45} rightX={65} y={47} r={3.3} color="#261B16" sleeping={sleeping} />
        </g>
      );
      break;

    case 'snowy':
      // Cream-white dragon with silver spines & silver-trimmed wings
      body = (
        <g>
          {/* Tail */}
          <path d="M84 82 Q104 82 106 70 Q100 66 94 74" fill="#FAF8F0" stroke="#DDD8C8" strokeWidth="1.2" />
          {/* Silver wings */}
          <path d="M40 66 Q14 48 16 68 Q28 74 42 74 Z" fill="#EFECE2" stroke="#CBCED3" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M80 66 Q106 48 104 68 Q92 74 78 74 Z" fill="#EFECE2" stroke="#CBCED3" strokeWidth="2.5" strokeLinejoin="round" />
          {/* Lying body */}
          <ellipse cx="60" cy="78" rx="31" ry="18" fill="#FAF8F0" />
          {/* Front paws */}
          <ellipse cx="40" cy="92" rx="10" ry="6" fill="#F4F1E6" />
          <ellipse cx="80" cy="92" rx="10" ry="6" fill="#F4F1E6" />
          {/* Silver back spines */}
          <polygon points="56,34 60,23 64,34" fill="#C9CDD2" />
          <polygon points="56,74 60,64 64,74" fill="#C9CDD2" />
          {/* Head & rounded snout */}
          <ellipse cx="60" cy="52" rx="22" ry="19" fill="#FAF8F0" />
          <ellipse cx="60" cy="60" rx="16" ry="10" fill="#FFFFFF" />
          {/* Little dragon ears */}
          <ellipse cx="41" cy="40" rx="7" ry="4.5" transform="rotate(-30 41 40)" fill="#E2E4E7" />
          <ellipse cx="79" cy="40" rx="7" ry="4.5" transform="rotate(30 79 40)" fill="#E2E4E7" />
          {/* Tiny nostrils */}
          <circle cx="55" cy="61" r="1.4" fill="#C9C3B8" />
          <circle cx="65" cy="61" r="1.4" fill="#C9C3B8" />
          <Eyes leftX={48} rightX={72} y={49} r={3} color="#1E1C1A" sleeping={sleeping} />
        </g>
      );
      break;

    case 'miffy':
      // Tall fluffy white bunny with upright ears & classic X mouth
      body = (
        <g>
          {/* Long upright ears */}
          <ellipse cx="49" cy="24" rx="9" ry="20" fill="#FBF9F4" stroke="#E8E1D7" strokeWidth="1.2" />
          <ellipse cx="71" cy="24" rx="9" ry="20" fill="#FBF9F4" stroke="#E8E1D7" strokeWidth="1.2" />
          {/* Body */}
          <ellipse cx="60" cy="84" rx="22" ry="19" fill="#FBF9F4" stroke="#E8E1D7" strokeWidth="1.2" />
          <ellipse cx="38" cy="84" rx="7" ry="10" transform="rotate(18 38 84)" fill="#FBF9F4" stroke="#E8E1D7" strokeWidth="1" />
          <ellipse cx="82" cy="84" rx="7" ry="10" transform="rotate(-18 82 84)" fill="#FBF9F4" stroke="#E8E1D7" strokeWidth="1" />
          <ellipse cx="49" cy="99" rx="8" ry="6" fill="#FBF9F4" stroke="#E8E1D7" strokeWidth="1" />
          <ellipse cx="71" cy="99" rx="8" ry="6" fill="#FBF9F4" stroke="#E8E1D7" strokeWidth="1" />
          {/* Head */}
          <ellipse cx="60" cy="54" rx="26" ry="21" fill="#FBF9F4" stroke="#E8E1D7" strokeWidth="1.2" />
          <Eyes leftX={47} rightX={73} y={53} r={3} color="#26201D" sleeping={sleeping} />
          {/* Classic X mouth */}
          <path d="M56 59 L64 65 M64 59 L56 65" stroke="#26201D" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
      break;

    case 'ella':
      // Shaggy warm taupe-brown elephant with floppy ears & curved trunk
      body = (
        <g>
          {/* Body */}
          <ellipse cx="60" cy="82" rx="27" ry="22" fill="#9D8371" />
          {/* Shaggy big ears */}
          <ellipse cx="29" cy="52" rx="16" ry="20" transform="rotate(-12 29 52)" fill="#8B7160" />
          <ellipse cx="91" cy="52" rx="16" ry="20" transform="rotate(12 91 52)" fill="#8B7160" />
          {/* Feet */}
          <ellipse cx="44" cy="97" rx="9" ry="6" fill="#8B7160" />
          <ellipse cx="76" cy="97" rx="9" ry="6" fill="#8B7160" />
          {/* Head */}
          <ellipse cx="60" cy="50" rx="24" ry="22" fill="#A68B78" />
          {/* Fluffy tuft */}
          <circle cx="56" cy="30" r="5" fill="#A68B78" />
          <circle cx="64" cy="31" r="4.5" fill="#A68B78" />
          {/* Curved trunk */}
          <path d="M52 54 C50 76 62 84 74 78 C77 76 75 70 70 71 C64 72 62 66 64 54 Z" fill="#9B806D" />
          <Eyes leftX={48} rightX={72} y={46} r={3} color="#261E1A" sleeping={sleeping} />
        </g>
      );
      break;

    case 'charles':
      // Sleek black cat with signature golden-yellow ringed eyes
      body = (
        <g>
          {/* Body */}
          <ellipse cx="60" cy="84" rx="22" ry="20" fill="#2A282B" />
          {/* Curled tail */}
          <path d="M78 90 Q98 92 98 76" fill="none" stroke="#2A282B" strokeWidth="8" strokeLinecap="round" />
          {/* Pointed ears */}
          <polygon points="35,44 37,20 53,34" fill="#2A282B" />
          <polygon points="85,44 83,20 67,34" fill="#2A282B" />
          <polygon points="40,38 41,26 49,34" fill="#464247" />
          <polygon points="80,38 79,26 71,34" fill="#464247" />
          {/* Head */}
          <ellipse cx="60" cy="50" rx="27" ry="22" fill="#2A282B" />
          {/* Signature yellow-ringed eyes */}
          {sleeping ? (
            <Eyes leftX={47} rightX={73} y={49} r={4} sleeping strokeColor="#E3BC54" />
          ) : (
            <g>
              <circle cx="47" cy="49" r="7" fill="#E3BC54" />
              <circle cx="73" cy="49" r="7" fill="#E3BC54" />
              <circle cx="47" cy="49" r="5" fill="#181619" />
              <circle cx="73" cy="49" r="5" fill="#181619" />
              <circle cx="45" cy="47" r="1.4" fill="#FFFFFF" opacity="0.7" />
              <circle cx="71" cy="47" r="1.4" fill="#FFFFFF" opacity="0.7" />
            </g>
          )}
          {/* Tiny muzzle line */}
          <path d="M58 57 Q60 60 62 57" fill="none" stroke="#7A7370" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      );
      break;

    case 'pammy':
      // Cute small round white panda with rosy cheeks
      body = (
        <g>
          {/* Round pillowy body */}
          <ellipse cx="60" cy="82" rx="20" ry="16" fill="#2B2829" />
          <ellipse cx="60" cy="84" rx="13" ry="12" fill="#FAF8F4" />
          {/* Black ears */}
          <circle cx="38" cy="36" r="10" fill="#2B2829" />
          <circle cx="82" cy="36" r="10" fill="#2B2829" />
          {/* Head */}
          <ellipse cx="60" cy="54" rx="27" ry="22" fill="#FAF8F4" stroke="#E8E1D7" strokeWidth="1.2" />
          {/* Eye patches */}
          <ellipse cx="46" cy="55" rx="8.5" ry="6.5" transform="rotate(-12 46 55)" fill="#2B2829" />
          <ellipse cx="74" cy="55" rx="8.5" ry="6.5" transform="rotate(12 74 55)" fill="#2B2829" />
          {/* Rosy cheeks */}
          <ellipse cx="38" cy="63" rx="4.5" ry="2.8" fill="#F2B1B1" opacity="0.85" />
          <ellipse cx="82" cy="63" rx="4.5" ry="2.8" fill="#F2B1B1" opacity="0.85" />
          {/* Nose & tiny mouth */}
          <ellipse cx="60" cy="60" rx="3.2" ry="2.2" fill="#2B2829" />
          <Eyes leftX={46} rightX={74} y={55} r={2.2} color="#FFFFFF" sleeping={sleeping} strokeColor="#FFFFFF" />
        </g>
      );
      break;

    case 'lanabelle':
      // Small shaggy grey bunny with floppy ears & tiny pink nose
      body = (
        <g>
          {/* Body */}
          <ellipse cx="60" cy="83" rx="22" ry="19" fill="#B5B7BA" />
          <ellipse cx="47" cy="97" rx="8" ry="6" fill="#A5A8AC" />
          <ellipse cx="73" cy="97" rx="8" ry="6" fill="#A5A8AC" />
          {/* Long floppy grey ears */}
          <ellipse cx="32" cy="58" rx="9" ry="22" transform="rotate(18 32 58)" fill="#A8AAAE" />
          <ellipse cx="88" cy="58" rx="9" ry="22" transform="rotate(-18 88 58)" fill="#A8AAAE" />
          {/* Head */}
          <ellipse cx="60" cy="50" rx="23" ry="20" fill="#BDBFC2" />
          {/* Fluffy cheeks */}
          <ellipse cx="60" cy="56" rx="14" ry="9" fill="#C9CBCE" />
          <ellipse cx="60" cy="55" rx="3.6" ry="2.6" fill="#E39EA4" />
          <Eyes leftX={49} rightX={71} y={48} r={3} color="#262223" sleeping={sleeping} />
        </g>
      );
      break;

    case 'bows':
      // Sunny yellow turtle with green rounded shell & rim
      body = (
        <g>
          {/* Tiny yellow stubby feet */}
          <ellipse cx="38" cy="89" rx="9" ry="6" fill="#F2CA5B" />
          <ellipse cx="82" cy="89" rx="9" ry="6" fill="#F2CA5B" />
          {/* Yellow head/body peeking out underneath */}
          <ellipse cx="60" cy="76" rx="28" ry="21" fill="#F7D36C" />
          {/* Green dome shell */}
          <path d="M26 60 C26 24 94 24 94 60 Z" fill="#8BC065" />
          {/* Shell segment lines */}
          <path d="M60 32 L60 58 M42 38 L46 58 M78 38 L74 58" stroke="#6E9F4D" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
          {/* Cute wide green shell rim */}
          <ellipse cx="60" cy="60" rx="38" ry="9" fill="#7FB55A" />
          <ellipse cx="60" cy="59" rx="34" ry="6" fill="#92C76C" opacity="0.5" />
          <Eyes leftX={44} rightX={76} y={79} r={3.2} color="#2B2418" sleeping={sleeping} />
        </g>
      );
      break;
  }

function SleepMaskOverlay({ anchor }: { anchor: PlushieAnchor }) {
  return (
    <g transform={`translate(${anchor.headX}, ${anchor.eyeY}) scale(${anchor.eyeSpread}, 1)`}>
      <line x1="-24" y1="-2" x2="-18" y2="-2" stroke="#454D6E" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="18" y1="-2" x2="24" y2="-2" stroke="#454D6E" strokeWidth="2.5" strokeLinecap="round" />
      <path
        d="M-21 -7 C-10 -10 10 -10 21 -7 C23 -2 21 7 12 8 C6 8 3 4 0 4 C-3 4 -6 8 -12 8 C-21 7 -23 -2 -21 -7 Z"
        fill="#5B6488"
        stroke="#454D6E"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="10.5" cy="-1" r="3.4" fill="#FBE8A6" />
      <circle cx="12.2" cy="-2" r="2.8" fill="#5B6488" />
    </g>
  );
}

  const effectiveOutfit =
    sleeping &&
    (outfitId === 'sunglasses' || outfitId === 'round_glasses' || outfitId === 'heart_shades')
      ? undefined
      : outfitId;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label={id}
      style={{ display: 'block', overflow: 'visible' }}
    >
      {/* Soft ground shadow */}
      <ellipse cx="60" cy="105" rx="34" ry="6" fill="#3B2E28" opacity="0.09" />
      {body}
      {sleeping && <SleepMaskOverlay anchor={PLUSHIE_ANCHORS[id]} />}
      <OutfitOverlay outfitId={effectiveOutfit} anchor={PLUSHIE_ANCHORS[id]} />
    </svg>
  );
}

export function SuitcaseArt({ stage }: { stage: 1 | 2 | 3 }) {
  return (
    <svg width="68" height="68" viewBox="0 0 80 80" aria-label="Travel suitcase">
      <ellipse cx="40" cy="70" rx="26" ry="5" fill="#3B2E28" opacity="0.1" />
      {/* Handle */}
      <path d="M30 28 V21 C30 18 33 16 36 16 H44 C47 16 50 18 50 21 V28" fill="none" stroke="#8F6A58" strokeWidth="4" strokeLinecap="round" />
      {/* Suitcase body */}
      <rect x="16" y="28" width="48" height="38" rx="8" fill="#D98B7C" stroke="#B6695B" strokeWidth="2.5" />
      {/* Straps */}
      <rect x="26" y="28" width="6" height="38" fill="#F2DEC6" opacity="0.85" />
      <rect x="48" y="28" width="6" height="38" fill="#F2DEC6" opacity="0.85" />
      {stage === 1 && (
        <text x="40" y="52" textAnchor="middle" fontSize="14" fill="#FFFFFF" fontWeight="700">
          ?
        </text>
      )}
      {stage >= 2 && (
        <rect x="33" y="38" width="14" height="10" rx="3" fill="#FBE8A6" stroke="#D1A943" strokeWidth="1.5" />
      )}
      {stage === 3 && (
        <g>
          <circle cx="56" cy="40" r="6" fill="#7FA98F" />
          <path d="M53.5 40 L55.5 42 L59 38" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}
