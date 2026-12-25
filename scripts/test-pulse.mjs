import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHECKIN_FRESH_MS,
  CHECKIN_PUSH_COOLDOWN_MS,
  STATUS_MAX_AGE_MS,
  decodeCheckinPayload,
  describeWeatherCode,
  encodeCheckinPayload,
  formatPartnerLocalTime,
  formatTemperature,
  getCheckinPreset,
  getPartnerSkyMood,
  isCheckinFresh,
  isCheckinPushCoolingDown,
  isStatusFresh,
} from '../src/lib/pulse.ts';

test('formatTemperature defaults to Fahrenheit and formats Celsius accurately', () => {
  assert.equal(formatTemperature(20), '68°F');
  assert.equal(formatTemperature(0, 'F'), '32°F');
  assert.equal(formatTemperature(20.4, 'C'), '20°C');
  assert.equal(formatTemperature(Number.NaN, 'F'), '--');
});

test('describeWeatherCode maps day/night WMO codes cleanly', () => {
  assert.deepEqual(describeWeatherCode(0, true), { label: 'Clear', iconKey: 'sun' });
  assert.deepEqual(describeWeatherCode(0, false), { label: 'Clear night', iconKey: 'moon' });
  assert.deepEqual(describeWeatherCode(2, true), { label: 'Partly cloudy', iconKey: 'cloud_sun' });
  assert.deepEqual(describeWeatherCode(2, false), { label: 'Partly cloudy', iconKey: 'cloud_moon' });
  assert.deepEqual(describeWeatherCode(45, true), { label: 'Foggy', iconKey: 'fog' });
  assert.deepEqual(describeWeatherCode(63, true), { label: 'Rain', iconKey: 'rain' });
  assert.deepEqual(describeWeatherCode(73, false), { label: 'Snow', iconKey: 'snow' });
  assert.deepEqual(describeWeatherCode(95, true), { label: 'Storm', iconKey: 'storm' });
});

test('freshness and cooldown windows behave accurately', () => {
  const now = new Date('2026-12-24T20:00:00Z').getTime();

  assert.equal(isStatusFresh(new Date(now - STATUS_MAX_AGE_MS + 1000).toISOString(), now), true);
  assert.equal(isStatusFresh(new Date(now - STATUS_MAX_AGE_MS - 1000).toISOString(), now), false);
  assert.equal(isStatusFresh(null, now), false);

  assert.equal(isCheckinFresh(new Date(now - CHECKIN_FRESH_MS + 1000).toISOString(), now), true);
  assert.equal(isCheckinFresh(new Date(now - CHECKIN_FRESH_MS - 1000).toISOString(), now), false);

  assert.equal(
    isCheckinPushCoolingDown(new Date(now - CHECKIN_PUSH_COOLDOWN_MS + 1000).toISOString(), now),
    true,
  );
  assert.equal(
    isCheckinPushCoolingDown(new Date(now - CHECKIN_PUSH_COOLDOWN_MS - 1000).toISOString(), now),
    false,
  );
});

test('formatPartnerLocalTime detects quiet hours accurately across time zones', () => {
  // 20:00 UTC -> 12:00 PM in LA (awake), 5:00 AM Dec 25 in Tokyo (quiet)
  const instant = new Date('2026-12-24T20:00:00Z');
  const la = formatPartnerLocalTime('America/Los_Angeles', 8, 22, instant);
  assert.equal(la.localHour, 12);
  assert.equal(la.isQuietHours, false);
  assert.ok(la.timeText.includes('12:00'));

  const tokyo = formatPartnerLocalTime('Asia/Tokyo', 8, 22, instant);
  assert.equal(tokyo.localHour, 5);
  assert.equal(tokyo.isQuietHours, true);
});

test('check-in payload encode/decode round-trip and malformed fallback', () => {
  const encoded = encodeCheckinPayload('rough_day', '  Long commute today  ');
  assert.deepEqual(decodeCheckinPayload(encoded), {
    kind: 'rough_day',
    note: 'Long commute today',
  });
  assert.equal(getCheckinPreset('rough_day').replyLabel, 'Sending big hugs');
  assert.deepEqual(decodeCheckinPayload('not-json'), { kind: 'thinking' });
  assert.deepEqual(decodeCheckinPayload('{"kind":"unknown"}'), { kind: 'thinking' });
});

test('getPartnerSkyMood reflects weather, quiet hours, sunrise, golden hour, and day', () => {
  assert.equal(getPartnerSkyMood({ localHour: 13, isQuietHours: false, weatherCode: 73, isDay: true }), 'snow');
  assert.equal(getPartnerSkyMood({ localHour: 13, isQuietHours: false, weatherCode: 61, isDay: true }), 'rain');
  assert.equal(getPartnerSkyMood({ localHour: 2, isQuietHours: true, weatherCode: 0, isDay: false }), 'night');
  assert.equal(getPartnerSkyMood({ localHour: 6, isQuietHours: false, weatherCode: 0, isDay: true }), 'sunrise');
  assert.equal(getPartnerSkyMood({ localHour: 18, isQuietHours: false, weatherCode: 1, isDay: true }), 'golden');
  assert.equal(getPartnerSkyMood({ localHour: 12, isQuietHours: false, weatherCode: 0, isDay: true }), 'day');
});
