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
  { token: 'sticker:snowy:sparkle', plushieId: 'snowy', label: 'Sparkle' },
  { token: 'sticker:ella:sweet', plushieId: 'ella', label: 'Sweet' },
  { token: 'sticker:pammy:snack', plushieId: 'pammy', label: 'Snack' },
  { token: 'sticker:lanabelle:dream', plushieId: 'lanabelle', label: 'Dream' },
];

export function parseStickerReaction(raw?: string | null): PlushieStickerReaction | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('sticker:')) return null;
  return PLUSHIE_STICKER_REACTIONS.find((s) => s.token === trimmed) ?? null;
}

export const MAX_CLIP_REPLY_LENGTH = 240;

export function encodeClipReply(text: string): string | null {
  const clean = text.trim().slice(0, MAX_CLIP_REPLY_LENGTH).trim();
  if (!clean) return null;
  return `reply:${clean}`;
}

export function parseClipReply(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  if (!raw.startsWith('reply:')) return null;
  const body = raw.slice('reply:'.length).trim();
  return body || null;
}

export type ClassifiedTextReaction =
  | { kind: 'sticker'; sticker: PlushieStickerReaction }
  | { kind: 'reply'; text: string }
  | { kind: 'emoji'; emoji: string };

export function classifyTextReaction(raw?: string | null): ClassifiedTextReaction {
  const sticker = parseStickerReaction(raw);
  if (sticker) {
    return { kind: 'sticker', sticker };
  }
  const reply = parseClipReply(raw);
  if (reply !== null) {
    return { kind: 'reply', text: reply };
  }
  return { kind: 'emoji', emoji: raw ?? '' };
}

export function formatReactionBadge(raw?: string | null): string {
  const classified = classifyTextReaction(raw);
  if (classified.kind === 'sticker') {
    const capName =
      classified.sticker.plushieId.charAt(0).toUpperCase() +
      classified.sticker.plushieId.slice(1);
    return `${capName} ${classified.sticker.label}`;
  }
  if (classified.kind === 'reply') {
    return '💬';
  }
  return classified.emoji;
}
