import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildHomeArcPath,
  decodeMemoryPinPayload,
  encodeMemoryPinPayload,
  haversineMiles,
  projectLatLon,
} from '../src/lib/memoryMap.ts';

test('projectLatLon maps geographic order cleanly', () => {
  const seattle = projectLatLon(47.61, -122.33);
  const nyc = projectLatLon(40.71, -74.01);
  const london = projectLatLon(51.51, -0.13);
  const tokyo = projectLatLon(35.68, 139.69);
  const equator = projectLatLon(0, 0);

  assert.ok(seattle.x < nyc.x);
  assert.ok(nyc.x < london.x);
  assert.ok(london.x < tokyo.x);
  assert.ok(seattle.y < equator.y);
  assert.ok(tokyo.y < equator.y);
});

test('haversineMiles calculates LA to NYC accurately', () => {
  const miles = haversineMiles(34.05, -118.24, 40.71, -74.01);
  assert.ok(miles >= 2415 && miles <= 2475, `Expected ~2445 miles, got ${miles}`);
  assert.equal(haversineMiles(40.71, -74.01, 40.71, -74.01), 0);
});

test('encodeMemoryPinPayload and decodeMemoryPinPayload round-trip cleanly with clamping', () => {
  const raw = encodeMemoryPinPayload({
    v: 1,
    placeName: '  Kyoto Bamboo Forest  ',
    lat: 120.555,
    lon: -200.444,
    date: 'Spring 2027',
    note: '  Walk here holding hands 🌸  ',
  });
  const decoded = decodeMemoryPinPayload(raw);
  assert.equal(decoded.placeName, 'Kyoto Bamboo Forest');
  assert.equal(decoded.lat, 85);
  assert.equal(decoded.lon, -180);
  assert.equal(decoded.date, 'Spring 2027');
  assert.equal(decoded.note, 'Walk here holding hands 🌸');

  const fallback = decodeMemoryPinPayload('not-json');
  assert.equal(fallback.placeName, 'Saved spot');
  assert.equal(fallback.lat, 0);
  assert.equal(fallback.lon, 0);
});

test('buildHomeArcPath returns a valid curved SVG quadratic path', () => {
  const path = buildHomeArcPath({ x: 170, y: 140 }, { x: 294, y: 144 });
  assert.match(path, /^M \d+(\.\d+)? \d+(\.\d+)? Q \d+(\.\d+)? \d+(\.\d+)? \d+(\.\d+)? \d+(\.\d+)?$/);
});
