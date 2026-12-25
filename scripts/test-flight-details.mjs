import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFlightStatusUrl,
  decodeVisitMetadata,
  encodeVisitMetadata,
  formatFlightLocalTime,
  formatFlightStatusTone,
  formatTerminalGate,
  lookupAirlineName,
  normalizeAeroDataBoxFlight,
  normalizeAviationstackFlight,
  normalizeFlightNumber,
} from '../src/lib/flightDetails.ts';

test('normalizeFlightNumber parses spaced, hyphenated, and ICAO numbers and rejects junk', () => {
  assert.deepEqual(normalizeFlightNumber('dl 402'), {
    compact: 'DL402',
    display: 'DL 402',
    airlineCode: 'DL',
  });
  assert.deepEqual(normalizeFlightNumber('B6-123'), {
    compact: 'B6123',
    display: 'B6 123',
    airlineCode: 'B6',
  });
  assert.deepEqual(normalizeFlightNumber('UA1842'), {
    compact: 'UA1842',
    display: 'UA 1842',
    airlineCode: 'UA',
  });
  assert.deepEqual(normalizeFlightNumber('DAL402'), {
    compact: 'DAL402',
    display: 'DAL 402',
    airlineCode: 'DAL',
  });
  assert.equal(normalizeFlightNumber(''), null);
  assert.equal(normalizeFlightNumber('hello world'), null);
  assert.equal(normalizeFlightNumber('12345'), null);
});

test('lookupAirlineName maps common IATA and ICAO codes', () => {
  assert.equal(lookupAirlineName('dl'), 'Delta Air Lines');
  assert.equal(lookupAirlineName('B6'), 'JetBlue');
  assert.equal(lookupAirlineName('NH'), 'ANA');
  assert.equal(lookupAirlineName('ZZ'), undefined);
});

test('encodeVisitMetadata and decodeVisitMetadata preserve legacy titles and flight payloads', () => {
  assert.equal(encodeVisitMetadata({ v: 1, title: '  NYC Weekend  ' }), 'NYC Weekend');
  assert.deepEqual(decodeVisitMetadata('NYC Weekend'), { v: 1, title: 'NYC Weekend' });
  assert.deepEqual(decodeVisitMetadata(''), { v: 1, title: '' });

  const encoded = encodeVisitMetadata({
    v: 1,
    title: 'Spring Trip',
    flight: {
      flightNumber: 'dl402',
      fromCode: 'lax',
      toCode: 'jfk',
      departLocal: '2027-01-15 08:30-08:00',
      arriveLocal: '2027-01-15 16:55-05:00',
      departTerminal: '3',
      departGate: '32B',
      status: 'Expected',
    },
  });
  const decoded = decodeVisitMetadata(encoded);
  assert.equal(decoded.title, 'Spring Trip');
  assert.equal(decoded.flight?.flightNumber, 'DL 402');
  assert.equal(decoded.flight?.airline, 'Delta Air Lines');
  assert.equal(decoded.flight?.fromCode, 'LAX');
  assert.equal(decoded.flight?.toCode, 'JFK');
  assert.equal(decoded.flight?.departTerminal, '3');
  assert.equal(decoded.flight?.departGate, '32B');
});

test('formatFlightLocalTime preserves airport local clock and terminal/gate/status format cleanly', () => {
  assert.equal(formatFlightLocalTime('2027-01-15 08:30-08:00'), '8:30 AM');
  assert.equal(formatFlightLocalTime('2027-01-15T16:55:00-05:00'), '4:55 PM');
  assert.equal(formatFlightLocalTime('00:05'), '12:05 AM');
  assert.equal(formatFlightLocalTime('9:15 pm'), '9:15 PM');

  assert.equal(formatTerminalGate('3', '32B'), 'T3 · Gate 32B');
  assert.equal(formatTerminalGate('4', undefined), 'Terminal 4');
  assert.equal(formatTerminalGate(undefined, 'A12'), 'Gate A12');
  assert.equal(formatTerminalGate('', ''), null);

  assert.equal(formatFlightStatusTone('Delayed'), 'amber');
  assert.equal(formatFlightStatusTone('Boarding'), 'primary');
  assert.equal(formatFlightStatusTone('Expected'), 'sage');
  assert.equal(formatFlightStatusTone('Unknown'), 'soft');

  assert.equal(
    buildFlightStatusUrl('dl 402'),
    'https://www.google.com/search?q=DL402%20flight%20status',
  );
  assert.equal(buildFlightStatusUrl('bad'), null);
});

test('normalizeAeroDataBoxFlight and normalizeAviationstackFlight map provider payloads', () => {
  const adb = normalizeAeroDataBoxFlight(
    {
      number: 'DL 402',
      status: 'Expected',
      airline: { name: 'Delta Air Lines' },
      departure: {
        airport: { iata: 'LAX', municipalityName: 'Los Angeles' },
        scheduledTime: { utc: '2027-01-15T16:30:00Z', local: '2027-01-15 08:30-08:00' },
        terminal: '3',
        gate: '32B',
      },
      arrival: {
        airport: { iata: 'JFK', municipalityName: 'New York' },
        revisedTime: { utc: '2027-01-15T22:05:00Z', local: '2027-01-15 17:05-05:00' },
        terminal: '4',
        gate: 'B22',
      },
    },
    'DL402',
    '2026-12-25T23:00:00Z',
  );
  assert.equal(adb?.flightNumber, 'DL 402');
  assert.equal(adb?.fromCode, 'LAX');
  assert.equal(adb?.fromCity, 'Los Angeles');
  assert.equal(adb?.toCode, 'JFK');
  assert.equal(adb?.toCity, 'New York');
  assert.equal(adb?.arriveLocal, '2027-01-15 17:05-05:00');
  assert.equal(adb?.arriveGate, 'B22');

  const av = normalizeAviationstackFlight(
    {
      flight_status: 'scheduled',
      airline: { name: 'United Airlines' },
      flight: { iata: 'UA1842' },
      departure: {
        iata: 'SFO',
        airport: 'San Francisco International',
        scheduled: '2026-12-26T09:15:00+00:00',
        terminal: '3',
        gate: 'E4',
      },
      arrival: {
        iata: 'EWR',
        airport: 'Newark Liberty International',
        estimated: '2026-12-26T17:45:00+00:00',
        terminal: 'C',
        gate: 'C74',
      },
    },
    'UA1842',
    '2026-12-25T23:00:00Z',
  );
  assert.equal(av?.flightNumber, 'UA 1842');
  assert.equal(av?.status, 'Scheduled');
  assert.equal(av?.fromCode, 'SFO');
  assert.equal(av?.toCode, 'EWR');
  assert.equal(av?.departGate, 'E4');
  assert.equal(av?.arriveGate, 'C74');
});
