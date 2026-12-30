import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDateIso,
  buildHomeArcPath,
  buildMemoryPhotoStoragePath,
  decodeMemoryPinPayload,
  encodeMemoryPinPayload,
  formatPinDate,
  groupPinsByCountry,
  haversineMiles,
  inferCountryAndCity,
  parseDateIsoParts,
  projectLatLon,
  sortMemoryPins,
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

test('encodeMemoryPinPayload and decodeMemoryPinPayload round-trip cleanly with clamping and photo metadata', () => {
  const photoPath = buildMemoryPhotoStoragePath('couple-123', 'photo-456');
  assert.equal(photoPath, 'couple-123/memory/photo-456.enc');

  const raw = encodeMemoryPinPayload({
    v: 1,
    placeName: '  Kyoto Bamboo Forest  ',
    city: '  Kyoto ',
    country: ' Japan ',
    lat: 120.555,
    lon: -200.444,
    dateIso: '2027-04',
    date: 'Spring 2027',
    note: '  Walk here holding hands 🌸  ',
    photoPath,
    photoIv: 'iv-base64==',
    photoMime: 'image/jpeg',
  });
  const decoded = decodeMemoryPinPayload(raw);
  assert.equal(decoded.placeName, 'Kyoto Bamboo Forest');
  assert.equal(decoded.city, 'Kyoto');
  assert.equal(decoded.country, 'Japan');
  assert.equal(decoded.lat, 85);
  assert.equal(decoded.lon, -180);
  assert.equal(decoded.dateIso, '2027-04');
  assert.equal(decoded.date, 'Spring 2027');
  assert.equal(decoded.note, 'Walk here holding hands 🌸');
  assert.equal(decoded.photoPath, photoPath);
  assert.equal(decoded.photoIv, 'iv-base64==');
  assert.equal(decoded.photoMime, 'image/jpeg');

  // Incomplete photo metadata (missing iv) should be dropped cleanly
  const noIv = decodeMemoryPinPayload(
    JSON.stringify({ v: 1, placeName: 'Paris', lat: 48.85, lon: 2.35, photoPath }),
  );
  assert.equal(noIv.photoPath, undefined);

  const fallback = decodeMemoryPinPayload('not-json');
  assert.equal(fallback.placeName, 'Saved spot');
  assert.equal(fallback.lat, 0);
  assert.equal(fallback.lon, 0);
});

test('inferCountryAndCity handles explicit fields and legacy comma-separated labels', () => {
  assert.deepEqual(
    inferCountryAndCity({ placeName: 'Fushimi Inari', city: 'Kyoto', country: 'JP' }),
    { city: 'Kyoto', country: 'Japan' },
  );
  assert.deepEqual(
    inferCountryAndCity({ placeName: 'Seattle, Washington, US' }),
    { city: 'Seattle', country: 'United States' },
  );
  assert.deepEqual(
    inferCountryAndCity({ placeName: 'Secret Beach' }),
    { city: 'Secret Beach', country: '' },
  );
});

test('buildDateIso, parseDateIsoParts, and formatPinDate handle partial and full dates', () => {
  assert.equal(buildDateIso('2026', '02', '31'), '2026-02-28');
  assert.equal(buildDateIso('2025', '12', ''), '2025-12');
  assert.equal(buildDateIso('2027', '', ''), '2027');
  assert.equal(buildDateIso('', '05', '12'), undefined);

  assert.deepEqual(parseDateIsoParts('2026-06-14'), { year: '2026', month: '06', day: '14' });
  assert.deepEqual(parseDateIsoParts(undefined, 'Dec 2025'), { year: '2025', month: '12', day: '' });
  assert.deepEqual(parseDateIsoParts(undefined, 'Spring 2027'), { year: '2027', month: '03', day: '' });

  assert.equal(formatPinDate({ dateIso: '2025-12-24' }), 'Dec 24, 2025');
  assert.equal(formatPinDate({ dateIso: '2025-12' }), 'Dec 2025');
  assert.equal(formatPinDate({ dateIso: '2025' }), '2025');
  assert.equal(formatPinDate({ date: 'One day soon' }), 'One day soon');
});

test('sortMemoryPins and groupPinsByCountry order by timeline, recent, and Country->City A-Z', () => {
  const sample = [
    {
      row: { id: '1', kind: 'visited', created_at: '2026-01-01T00:00:00Z' },
      payload: { v: 1, placeName: 'Seattle, WA, US', lat: 47.6, lon: -122.3, dateIso: '2024-08' },
    },
    {
      row: { id: '2', kind: 'visited', created_at: '2026-01-05T00:00:00Z' },
      payload: { v: 1, placeName: 'Tokyo, JP', lat: 35.68, lon: 139.69, dateIso: '2025-11' },
    },
    {
      row: { id: '3', kind: 'dream', created_at: '2026-01-03T00:00:00Z' },
      payload: { v: 1, placeName: 'Kyoto, JP', lat: 35.01, lon: 135.76, dateIso: '2027-04' },
    },
    {
      row: { id: '4', kind: 'visited', created_at: '2026-01-04T00:00:00Z' },
      payload: { v: 1, placeName: 'Mystery Cabin', lat: 40, lon: -100 },
    },
    {
      row: { id: '5', kind: 'visited', created_at: '2026-01-02T00:00:00Z' },
      payload: { v: 1, placeName: 'Austin, TX, US', lat: 30.26, lon: -97.74, dateIso: '2026-02-14' },
    },
  ];

  // Recent: created_at desc
  assert.deepEqual(
    sortMemoryPins(sample, 'recent').map((i) => i.row.id),
    ['2', '4', '3', '5', '1'],
  );

  // Timeline (all): dated newest first, undated at end
  assert.deepEqual(
    sortMemoryPins(sample, 'timeline', 'all').map((i) => i.row.id),
    ['3', '5', '2', '1', '4'],
  );

  // Timeline (dream): soonest planned trip first
  const dreams = [
    {
      row: { id: 'd1', kind: 'dream', created_at: '2026-01-01T00:00:00Z' },
      payload: { v: 1, placeName: 'Rome, IT', lat: 41.9, lon: 12.5, dateIso: '2028-05' },
    },
    {
      row: { id: 'd2', kind: 'dream', created_at: '2026-01-02T00:00:00Z' },
      payload: { v: 1, placeName: 'Kyoto, JP', lat: 35.0, lon: 135.7, dateIso: '2027-04' },
    },
    {
      row: { id: 'd3', kind: 'dream', created_at: '2026-01-03T00:00:00Z' },
      payload: { v: 1, placeName: 'Bali, ID', lat: -8.4, lon: 115.2 },
    },
  ];
  assert.deepEqual(
    sortMemoryPins(dreams, 'timeline', 'dream').map((i) => i.row.id),
    ['d2', 'd1', 'd3'],
  );

  // A–Z: Country A–Z first, then City A–Z, unknown country last
  const az = sortMemoryPins(sample, 'az');
  assert.deepEqual(
    az.map((i) => i.row.id),
    ['3', '2', '5', '1', '4'], // Japan (Kyoto, Tokyo), United States (Austin, Seattle), Other (Mystery Cabin)
  );
  const grouped = groupPinsByCountry(az);
  assert.deepEqual(
    grouped.map((g) => [g.country, g.items.map((i) => i.row.id)]),
    [
      ['Japan', ['3', '2']],
      ['United States', ['5', '1']],
      ['Other', ['4']],
    ],
  );
});

test('buildHomeArcPath returns a valid curved SVG quadratic path', () => {
  const path = buildHomeArcPath({ x: 170, y: 140 }, { x: 294, y: 144 });
  assert.match(path, /^M \d+(\.\d+)? \d+(\.\d+)? Q \d+(\.\d+)? \d+(\.\d+)? \d+(\.\d+)? \d+(\.\d+)?$/);
});

test('MemoryPinPayload reactions encode and decode cleanly', () => {
  const encoded = encodeMemoryPinPayload({
    v: 1,
    placeName: 'Kyoto',
    lat: 35.01,
    lon: 135.76,
    reactions: { kris: '✈️', tiff: '❤️' },
  });
  assert.deepEqual(decodeMemoryPinPayload(encoded).reactions, { kris: '✈️', tiff: '❤️' });
});
