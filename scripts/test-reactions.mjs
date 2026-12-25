import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PLUSHIE_STICKER_REACTIONS,
  formatReactionBadge,
  parseStickerReaction,
} from '../src/lib/reactions.ts';

test('parseStickerReaction recognizes valid tokens and ignores plain emojis or bad tokens', () => {
  assert.equal(PLUSHIE_STICKER_REACTIONS.length, 6);
  const rogers = parseStickerReaction('sticker:rogers:yay');
  assert.ok(rogers);
  assert.equal(rogers.plushieId, 'rogers');
  assert.equal(rogers.label, 'Yay!');

  assert.equal(parseStickerReaction('❤️'), null);
  assert.equal(parseStickerReaction('sticker:unknown:foo'), null);
  assert.equal(parseStickerReaction(''), null);
  assert.equal(parseStickerReaction(null), null);
});

test('formatReactionBadge formats sticker badges cleanly and preserves emojis', () => {
  assert.equal(formatReactionBadge('sticker:miffy:love'), 'Miffy Love');
  assert.equal(formatReactionBadge('🥰'), '🥰');
});
