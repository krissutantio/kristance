/**
 * Plushie sticker reaction tokens encoded safely inside existing encrypted
 * clip_reactions.emoji_ciphertext (zero SQL migration needed!).
 */

import type { PlushieId } from './petLogic';

export interface PlushieStickerReaction {
  token: string;
  plushieId: PlushieId;
  label: string;
}

export const PLUSHIE_STICKER_REACTIONS: PlushieStickerReaction[] = [
  { token: 'sticker:rogers:yay', plushieId: 'rogers', label: 'Yay!' },
  { token: 'sticker:ellie:blush', plushieId: 'ellie', label: 'Blush' },
  { token: 'sticker:miffy:love', plushieId: 'miffy', label: 'Love' },
  { token: 'sticker:bows:cozy', plushieId: 'bows', label: 'Cozy' },
  { token: 'sticker:chubs:hugs', plushieId: 'chubs', label: 'Hugs' },
  { token: 'sticker:charles:cool', plushieId: 'charles', label: 'Cool' },
];

export function parseStickerReaction(raw?: string | null): PlushieStickerReaction | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('sticker:')) return null;
  return PLUSHIE_STICKER_REACTIONS.find((s) => s.token === trimmed) ?? null;
}

export function formatReactionBadge(raw?: string | null): string {
  const sticker = parseStickerReaction(raw);
  if (sticker) {
    const capName = sticker.plushieId.charAt(0).toUpperCase() + sticker.plushieId.slice(1);
    return `${capName} ${sticker.label}`;
  }
  return raw ?? '';
}
