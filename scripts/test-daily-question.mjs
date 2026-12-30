import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DAILY_PROMPTS,
  buildDailyQuestionClaimKey,
  computeDailyQuestionState,
  decodeDailyAnswer,
  encodeDailyAnswer,
  pickDailyQuestion,
} from '../src/lib/dailyQuestion.ts';

test('DAILY_PROMPTS contains 60 unique prompts across all 5 categories', () => {
  assert.ok(DAILY_PROMPTS.length >= 60);
  const ids = new Set(DAILY_PROMPTS.map((p) => p.id));
  const texts = new Set(DAILY_PROMPTS.map((p) => p.text.trim().toLowerCase()));
  assert.equal(ids.size, DAILY_PROMPTS.length);
  assert.equal(texts.size, DAILY_PROMPTS.length);

  const categories = new Set(DAILY_PROMPTS.map((p) => p.category));
  for (const cat of ['Playful', 'Cozy', 'Memories', 'Future', 'Appreciation']) {
    assert.ok(categories.has(cat), `Missing category: ${cat}`);
  }
});

test('pickDailyQuestion is deterministic for the same couple and date', () => {
  const q1 = pickDailyQuestion('2026-12-24', 'couple-abc');
  const q2 = pickDailyQuestion('2026-12-24', 'couple-abc');
  assert.deepEqual(q1, q2);

  // Across a week, multiple distinct prompts should appear
  const weekIds = new Set();
  for (let day = 18; day <= 27; day += 1) {
    weekIds.add(pickDailyQuestion(`2026-12-${day}`, 'couple-abc').id);
  }
  assert.ok(weekIds.size >= 5);
});

test('computeDailyQuestionState enforces strict blind reveal until both reply', () => {
  assert.deepEqual(computeDailyQuestionState({ myAnswer: false, partnerAnswer: false }), {
    state: 'neither',
    canRevealPartner: false,
  });
  assert.deepEqual(computeDailyQuestionState({ myAnswer: false, partnerAnswer: true }), {
    state: 'partner_only',
    canRevealPartner: false,
  });
  assert.deepEqual(computeDailyQuestionState({ myAnswer: true, partnerAnswer: false }), {
    state: 'mine_only',
    canRevealPartner: false,
  });
  assert.deepEqual(computeDailyQuestionState({ myAnswer: true, partnerAnswer: true }), {
    state: 'revealed',
    canRevealPartner: true,
  });
});

test('buildDailyQuestionClaimKey formats deterministically for anti-cheat', () => {
  assert.equal(buildDailyQuestionClaimKey('2026-12-24'), 'daily_q:2026-12-24');
});

test('encodeDailyAnswer and decodeDailyAnswer preserve legacy text and reactions', () => {
  assert.deepEqual(decodeDailyAnswer('Legacy plain reply'), { text: 'Legacy plain reply' });
  assert.equal(encodeDailyAnswer('  Cozy morning  '), 'Cozy morning');
  const wrapped = encodeDailyAnswer('Cozy morning', '❤️');
  assert.deepEqual(decodeDailyAnswer(wrapped), { text: 'Cozy morning', reaction: '❤️' });
});
