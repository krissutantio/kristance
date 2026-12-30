import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_CLIP_REPLY_LENGTH,
  PLUSHIE_STICKER_REACTIONS,
  classifyTextReaction,
  encodeClipReply,
  formatReactionBadge,
  parseClipReply,
  parseStickerReaction,
} from '../src/lib/reactions.ts';

test('parseStickerReaction recognizes valid tokens and ignores plain emojis or bad tokens', () => {
  assert.equal(PLUSHIE_STICKER_REACTIONS.length, 10);
  const rogers = parseStickerReaction('sticker:rogers:yay');
  assert.ok(rogers);
  assert.equal(rogers.plushieId, 'rogers');
  assert.equal(rogers.label, 'Yay!');
  const snowy = parseStickerReaction('sticker:snowy:sparkle');
  assert.ok(snowy);
  assert.equal(snowy.plushieId, 'snowy');

  assert.equal(parseStickerReaction('❤️'), null);
  assert.equal(parseStickerReaction('sticker:unknown:foo'), null);
  assert.equal(parseStickerReaction(''), null);
  assert.equal(parseStickerReaction(null), null);
});

test('encodeClipReply and parseClipReply handle trimming, empty input, and 240-char cap', () => {
  assert.equal(encodeClipReply('   '), null);
  assert.equal(encodeClipReply(''), null);

  const encoded = encodeClipReply('  miss you!  ');
  assert.equal(encoded, 'reply:miss you!');
  assert.equal(parseClipReply(encoded), 'miss you!');

  const longInput = 'a'.repeat(MAX_CLIP_REPLY_LENGTH + 40);
  const capped = encodeClipReply(longInput);
  assert.equal(capped, `reply:${'a'.repeat(MAX_CLIP_REPLY_LENGTH)}`);
  assert.equal(parseClipReply(capped)?.length, MAX_CLIP_REPLY_LENGTH);

  assert.equal(parseClipReply('reply:   '), null);
  assert.equal(parseClipReply('sticker:miffy:love'), null);
  assert.equal(parseClipReply('❤️'), null);
  assert.equal(parseClipReply(null), null);
});

test('classifyTextReaction distinguishes stickers, replies, and emojis', () => {
  const sticker = classifyTextReaction('sticker:bows:cozy');
  assert.equal(sticker.kind, 'sticker');
  if (sticker.kind === 'sticker') {
    assert.equal(sticker.sticker.plushieId, 'bows');
  }

  const reply = classifyTextReaction('reply:so cute');
  assert.deepEqual(reply, { kind: 'reply', text: 'so cute' });

  const emoji = classifyTextReaction('🥰');
  assert.deepEqual(emoji, { kind: 'emoji', emoji: '🥰' });
});

test('formatReactionBadge formats sticker badges, replies, and preserves emojis', () => {
  assert.equal(formatReactionBadge('sticker:miffy:love'), 'Miffy Love');
  assert.equal(formatReactionBadge('reply:hey there'), '💬');
  assert.equal(formatReactionBadge('🥰'), '🥰');
});
