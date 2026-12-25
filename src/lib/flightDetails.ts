/**
 * Pure E2EE Visit Flight Details helpers for the Boarding Pass.
 * Zero DOM dependencies so Node unit tests can import this directly.
 */

export interface VisitFlightDetails {
  flightNumber: string;
  airline?: string;
  fromCode?: string;
  fromCity?: string;
  toCode?: string;
  toCity?: string;
  departIso?: string;
  arriveIso?: string;
  departLocal?: string;
  arriveLocal?: string;
  departTerminal?: string;
  departGate?: string;
  arriveTerminal?: string;
  arriveGate?: string;
  status?: string;
  lastPulledAt?: string;
}

export interface VisitMetadataPayload {
  v: 1;
  title: string;
  flight?: VisitFlightDetails;
}

export interface NormalizedFlightNumber {
  compact: string;
  display: string;
  airlineCode: string;
}

const AIRLINE_NAMES: Record<string, string> = {
  DL: 'Delta Air Lines',
  UA: 'United Airlines',
  AA: 'American Airlines',
  WN: 'Southwest Airlines',
  B6: 'JetBlue',
  AS: 'Alaska Airlines',
  NK: 'Spirit Airlines',
  F9: 'Frontier Airlines',
  G4: 'Allegiant Air',
  HA: 'Hawaiian Airlines',
  SY: 'Sun Country',
  MX: 'Breeze Airways',
  XP: 'Avelo Airlines',
  AC: 'Air Canada',
  WS: 'WestJet',
  AM: 'Aeromexico',
  BA: 'British Airways',
  VS: 'Virgin Atlantic',
  LH: 'Lufthansa',
  AF: 'Air France',
  KL: 'KLM',
  LX: 'SWISS',
  IB: 'Iberia',
  AY: 'Finnair',
  SK: 'SAS',
  JL: 'Japan Airlines',
  NH: 'ANA',
  KE: 'Korean Air',
  OZ: 'Asiana Airlines',
  CX: 'Cathay Pacific',
  BR: 'EVA Air',
  CI: 'China Airlines',
  JX: 'STARLUX Airlines',
  SQ: 'Singapore Airlines',
  QF: 'Qantas',
  NZ: 'Air New Zealand',
  EK: 'Emirates',
  QR: 'Qatar Airways',
  EY: 'Etihad Airways',
  TK: 'Turkish Airlines',
  DAL: 'Delta Air Lines',
  UAL: 'United Airlines',
  AAL: 'American Airlines',
  SWA: 'Southwest Airlines',
  JBU: 'JetBlue',
  ASA: 'Alaska Airlines',
  ACA: 'Air Canada',
  BAW: 'British Airways',
  DLH: 'Lufthansa',
  AFR: 'Air France',
  KLM: 'KLM',
  JAL: 'Japan Airlines',
  ANA: 'ANA',
};

function cleanStr(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function cleanAirportCode(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const cleaned = value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length < 2) return undefined;
  return cleaned.slice(0, 4);
}

export function normalizeFlightNumber(raw: string): NormalizedFlightNumber | null {
  const cleaned = raw.trim().toUpperCase().replace(/[\s-]+/g, '');
  const match = cleaned.match(/^([A-Z]{2}|[A-Z]\d|\d[A-Z]|[A-Z]{3})(\d{1,4})$/);
  if (!match) return null;
  const [, code, num] = match;
  return {
    compact: `${code}${num}`,
    display: `${code} ${num}`,
    airlineCode: code,
  };
}

export function lookupAirlineName(airlineCode: string): string | undefined {
  const key = airlineCode.trim().toUpperCase();
  return AIRLINE_NAMES[key];
}

export function sanitizeFlightDetails(
  flight?: Partial<VisitFlightDetails> | null,
): VisitFlightDetails | undefined {
  if (!flight || typeof flight !== 'object') return undefined;

  const rawNum = typeof flight.flightNumber === 'string' ? flight.flightNumber.trim() : '';
  const norm = rawNum ? normalizeFlightNumber(rawNum) : null;
  const flightNumber = norm ? norm.display : rawNum.toUpperCase().slice(0, 12);

  const fromCode = cleanAirportCode(flight.fromCode);
  const toCode = cleanAirportCode(flight.toCode);
  const airline =
    cleanStr(flight.airline, 48) ?? (norm ? lookupAirlineName(norm.airlineCode) : undefined);

  if (!flightNumber && !fromCode && !toCode && !airline) {
    return undefined;
  }

  const out: VisitFlightDetails = {
    flightNumber,
  };
  const assign = <K extends keyof VisitFlightDetails>(key: K, val: VisitFlightDetails[K]) => {
    if (val !== undefined && val !== '') out[key] = val;
  };

  assign('airline', airline);
  assign('fromCode', fromCode);
  assign('fromCity', cleanStr(flight.fromCity, 40));
  assign('toCode', toCode);
  assign('toCity', cleanStr(flight.toCity, 40));
  assign('departIso', cleanStr(flight.departIso, 40));
  assign('arriveIso', cleanStr(flight.arriveIso, 40));
  assign('departLocal', cleanStr(flight.departLocal, 40));
  assign('arriveLocal', cleanStr(flight.arriveLocal, 40));
  assign('departTerminal', cleanStr(flight.departTerminal, 12));
  assign('departGate', cleanStr(flight.departGate, 12));
  assign('arriveTerminal', cleanStr(flight.arriveTerminal, 12));
  assign('arriveGate', cleanStr(flight.arriveGate, 12));
  assign('status', cleanStr(flight.status, 32));
  assign('lastPulledAt', cleanStr(flight.lastPulledAt, 40));

  return out;
}

export function encodeVisitMetadata(payload: VisitMetadataPayload): string {
  const title = payload.title.trim();
  const flight = sanitizeFlightDetails(payload.flight);
  if (!flight) {
    return title;
  }
  return JSON.stringify({ v: 1, title, flight });
}

export function decodeVisitMetadata(raw?: string | null): VisitMetadataPayload {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) {
    return { v: 1, title: '' };
  }
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        v?: unknown;
        title?: unknown;
        flight?: Partial<VisitFlightDetails> | null;
      };
      if (parsed && typeof parsed === 'object' && parsed.v === 1) {
        return {
          v: 1,
          title: typeof parsed.title === 'string' ? parsed.title.trim() : '',
          flight: sanitizeFlightDetails(parsed.flight),
        };
      }
    } catch {
      // Fall through to legacy plain-string title
    }
  }
  return { v: 1, title: trimmed };
}

function formatHourMinute12(hour24: number, minute: number): string {
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = hour24 % 12 || 12;
  const mm = String(minute).padStart(2, '0');
  return `${h12}:${mm} ${period}`;
}

export function formatFlightLocalTime(
  localStr?: string | null,
  fallbackIso?: string | null,
): string | null {
  const raw = localStr?.trim() ?? '';
  if (raw) {
    const isoLocalMatch = raw.match(/^\d{4}-\d{2}-\d{2}[T ](\d{2}):(\d{2})/);
    if (isoLocalMatch) {
      const hh = Number.parseInt(isoLocalMatch[1], 10);
      const mm = Number.parseInt(isoLocalMatch[2], 10);
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
        return formatHourMinute12(hh, mm);
      }
    }

    const hm12Match = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (hm12Match) {
      const h = Number.parseInt(hm12Match[1], 10);
      const mm = hm12Match[2];
      const period = hm12Match[3].toUpperCase();
      return `${h}:${mm} ${period}`;
    }

    const hm24Match = raw.match(/^(\d{1,2}):(\d{2})$/);
    if (hm24Match) {
      const hh = Number.parseInt(hm24Match[1], 10);
      const mm = Number.parseInt(hm24Match[2], 10);
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
        return formatHourMinute12(hh, mm);
      }
    }
  }

  if (fallbackIso) {
    const dt = new Date(fallbackIso);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    }
  }

  return null;
}

export function formatTerminalGate(terminal?: string, gate?: string): string | null {
  const t = terminal?.trim();
  const g = gate?.trim();
  if (t && g) return `T${t} · Gate ${g}`;
  if (t) return `Terminal ${t}`;
  if (g) return `Gate ${g}`;
  return null;
}

export function formatFlightStatusTone(
  status?: string,
): 'sage' | 'amber' | 'primary' | 'soft' {
  const s = status?.trim().toLowerCase() ?? '';
  if (!s) return 'soft';
  if (
    s.includes('delay') ||
    s.includes('cancel') ||
    s.includes('divert') ||
    s.includes('late')
  ) {
    return 'amber';
  }
  if (
    s.includes('boarding') ||
    s.includes('enroute') ||
    s.includes('en route') ||
    s.includes('active') ||
    s.includes('departed') ||
    s.includes('approaching')
  ) {
    return 'primary';
  }
  if (
    s.includes('landed') ||
    s.includes('arrived') ||
    s.includes('on time') ||
    s.includes('expected') ||
    s.includes('scheduled')
  ) {
    return 'sage';
  }
  return 'soft';
}

export function buildFlightStatusUrl(flightNumber?: string | null): string | null {
  const norm = normalizeFlightNumber(flightNumber ?? '');
  if (!norm) return null;
  return `https://www.google.com/search?q=${encodeURIComponent(`${norm.compact} flight status`)}`;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function normalizeAeroDataBoxFlight(
  rawFlight: unknown,
  fallbackFlightNumber: string,
  nowIso: string = new Date().toISOString(),
): VisitFlightDetails | null {
  const rec = asRecord(rawFlight);
  if (!rec) return null;

  const airline = asRecord(rec.airline);
  const dep = asRecord(rec.departure);
  const arr = asRecord(rec.arrival);
  const depAirport = asRecord(dep?.airport);
  const arrAirport = asRecord(arr?.airport);
  const depTime = asRecord(dep?.revisedTime) ?? asRecord(dep?.predictedTime) ?? asRecord(dep?.scheduledTime);
  const arrTime = asRecord(arr?.revisedTime) ?? asRecord(arr?.predictedTime) ?? asRecord(arr?.scheduledTime);

  const num = cleanStr(rec.number, 16) ?? fallbackFlightNumber;
  return sanitizeFlightDetails({
    flightNumber: num,
    airline: cleanStr(airline?.name, 48),
    fromCode: cleanAirportCode(depAirport?.iata ?? depAirport?.icao),
    fromCity: cleanStr(depAirport?.municipalityName ?? depAirport?.shortName, 40),
    toCode: cleanAirportCode(arrAirport?.iata ?? arrAirport?.icao),
    toCity: cleanStr(arrAirport?.municipalityName ?? arrAirport?.shortName, 40),
    departIso: cleanStr(depTime?.utc, 40),
    arriveIso: cleanStr(arrTime?.utc, 40),
    departLocal: cleanStr(depTime?.local, 40),
    arriveLocal: cleanStr(arrTime?.local, 40),
    departTerminal: cleanStr(dep?.terminal, 12),
    departGate: cleanStr(dep?.gate, 12),
    arriveTerminal: cleanStr(arr?.terminal, 12),
    arriveGate: cleanStr(arr?.gate, 12),
    status: cleanStr(rec.status, 32),
    lastPulledAt: nowIso,
  }) ?? null;
}

export function normalizeAviationstackFlight(
  rawFlight: unknown,
  fallbackFlightNumber: string,
  nowIso: string = new Date().toISOString(),
): VisitFlightDetails | null {
  const rec = asRecord(rawFlight);
  if (!rec) return null;

  const airline = asRecord(rec.airline);
  const flight = asRecord(rec.flight);
  const dep = asRecord(rec.departure);
  const arr = asRecord(rec.arrival);

  const rawStatus = cleanStr(rec.flight_status, 32);
  const status = rawStatus
    ? rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1).toLowerCase()
    : undefined;

  const depTimeRaw = cleanStr(dep?.estimated ?? dep?.scheduled, 40);
  const arrTimeRaw = cleanStr(arr?.estimated ?? arr?.scheduled, 40);

  return sanitizeFlightDetails({
    flightNumber: cleanStr(flight?.iata ?? flight?.icao, 16) ?? fallbackFlightNumber,
    airline: cleanStr(airline?.name, 48),
    fromCode: cleanAirportCode(dep?.iata ?? dep?.icao),
    fromCity: cleanStr(dep?.airport, 40),
    toCode: cleanAirportCode(arr?.iata ?? arr?.icao),
    toCity: cleanStr(arr?.airport, 40),
    departIso: depTimeRaw,
    arriveIso: arrTimeRaw,
    departLocal: depTimeRaw,
    arriveLocal: arrTimeRaw,
    departTerminal: cleanStr(dep?.terminal, 12),
    departGate: cleanStr(dep?.gate, 12),
    arriveTerminal: cleanStr(arr?.terminal, 12),
    arriveGate: cleanStr(arr?.gate, 12),
    status,
    lastPulledAt: nowIso,
  }) ?? null;
}
