// Kristance Edge Function: Hourly Web Push Prompts, 30-Day Media Cleanup & Private Flight Lookup
// Deploy with: supabase functions deploy kristance-scheduler --no-verify-jwt
// (This function enforces its own auth: JWT for "test_me", "notify_partner" & "flight_lookup", CRON_SECRET for "hourly_tick" & "cleanup".)

import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MEDIA_BUCKET = 'couple-media';

interface ProfileRow {
  id: string;
  couple_id: string | null;
  timezone: string;
  wake_hour: number;
  sleep_hour: number;
  prompt_mode: 'hourly' | 'low_key';
  prompts_paused: boolean;
  prompts_paused_until: string | null;
  last_prompted_slot: string | null;
}

interface PushSubRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface ClipRefRow {
  id: string;
  user_id: string;
  local_date: string;
  hour_slot: number;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function getLocalClockInTimezone(date: Date, timeZone: string): { localDate: string; localHour: number } {
  let safeTz = timeZone || 'UTC';
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: safeTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    });
  } catch {
    safeTz = 'UTC';
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: safeTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    });
  }

  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  const hourRaw = Number.parseInt(map.hour ?? '0', 10);
  return {
    localDate: `${map.year}-${map.month}-${map.day}`,
    localHour: Number.isNaN(hourRaw) ? 0 : hourRaw % 24,
  };
}

function getActiveWakingHours(wakeHour: number, sleepHour: number): number[] {
  const start = Math.max(0, Math.min(23, wakeHour));
  const end = Math.max(0, Math.min(23, sleepHour));
  const hours: number[] = [];

  if (start <= end) {
    for (let h = start; h <= end; h += 1) hours.push(h);
  } else {
    for (let h = start; h <= 23; h += 1) hours.push(h);
    for (let h = 0; h <= end; h += 1) hours.push(h);
  }
  return hours;
}

function getLowKeyHours(wakeHour: number, sleepHour: number): number[] {
  const active = getActiveWakingHours(wakeHour, sleepHour);
  if (active.length <= 4) return active;

  const picks = new Set<number>();
  for (let i = 0; i < 4; i += 1) {
    const idx = Math.round((i * (active.length - 1)) / 3);
    picks.add(active[idx]);
  }
  return active.filter((h) => picks.has(h));
}

function shouldPromptUser(
  profile: ProfileRow,
  localDate: string,
  localHour: number,
  alreadyPostedThisHour: boolean,
  nowMs: number,
): boolean {
  if (profile.prompts_paused) return false;
  if (profile.prompts_paused_until) {
    const untilMs = new Date(profile.prompts_paused_until).getTime();
    if (!Number.isNaN(untilMs) && untilMs > nowMs) return false;
  }

  const slotKey = `${localDate}-${localHour}`;
  if (profile.last_prompted_slot === slotKey) return false;
  if (alreadyPostedThisHour) return false;

  const active = getActiveWakingHours(profile.wake_hour, profile.sleep_hour);
  if (!active.includes(localHour)) return false;

  if (profile.prompt_mode === 'low_key') {
    const lowKey = getLowKeyHours(profile.wake_hour, profile.sleep_hour);
    return lowKey.includes(localHour);
  }

  return true;
}

async function sendToSubscriptions(
  adminClient: ReturnType<typeof createClient>,
  subs: PushSubRow[],
  payload: { title: string; body: string; tag: string },
): Promise<{ sent: number; failed: number; pruned: number }> {
  let sent = 0;
  let failed = 0;
  const staleIds: string[] = [];

  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        JSON.stringify(payload),
      );
      sent += 1;
    } catch (err) {
      const statusCode =
        err && typeof err === 'object' && 'statusCode' in err
          ? Number((err as { statusCode: unknown }).statusCode)
          : 0;
      if (statusCode === 404 || statusCode === 410) {
        staleIds.push(sub.id);
      } else {
        failed += 1;
      }
    }
  }

  if (staleIds.length > 0) {
    await adminClient.from('push_subscriptions').delete().in('id', staleIds);
  }

  return { sent, failed, pruned: staleIds.length };
}

async function cleanupExpiredMedia(
  adminClient: ReturnType<typeof createClient>,
): Promise<{ deletedClips: number; deletedOotds: number; deletedObjects: number }> {
  const nowIso = new Date().toISOString();
  let deletedClips = 0;
  let deletedOotds = 0;
  let deletedObjects = 0;

  // 1. Expired video clips + associated voice note reactions
  const { data: expiredClips, error: clipsErr } = await adminClient
    .from('clips')
    .select('id, storage_path')
    .lte('expires_at', nowIso)
    .limit(100);

  if (!clipsErr && expiredClips && expiredClips.length > 0) {
    const clipIds = expiredClips.map((c: { id: string }) => c.id);
    const paths: string[] = expiredClips
      .map((c: { storage_path: string }) => c.storage_path)
      .filter(Boolean);

    const { data: voiceRows } = await adminClient
      .from('clip_reactions')
      .select('voice_storage_path')
      .in('clip_id', clipIds)
      .not('voice_storage_path', 'is', null);

    if (voiceRows) {
      for (const row of voiceRows as Array<{ voice_storage_path: string | null }>) {
        if (row.voice_storage_path) paths.push(row.voice_storage_path);
      }
    }

    if (paths.length > 0) {
      const { error: rmErr } = await adminClient.storage.from(MEDIA_BUCKET).remove(paths);
      if (!rmErr) deletedObjects += paths.length;
    }

    const { error: delErr } = await adminClient.from('clips').delete().in('id', clipIds);
    if (!delErr) deletedClips = clipIds.length;
  }

  // 2. Expired non-favorite OOTD photos (Option B: starred favorites stay encrypted!)
  const { data: expiredOotds, error: ootdErr } = await adminClient
    .from('ootd_posts')
    .select('id, storage_path')
    .eq('is_favorite', false)
    .lte('expires_at', nowIso)
    .limit(100);

  if (!ootdErr && expiredOotds && expiredOotds.length > 0) {
    const ootdIds = expiredOotds.map((p: { id: string }) => p.id);
    const ootdPaths: string[] = expiredOotds
      .map((p: { storage_path: string }) => p.storage_path)
      .filter(Boolean);

    if (ootdPaths.length > 0) {
      const { error: rmErr } = await adminClient.storage.from(MEDIA_BUCKET).remove(ootdPaths);
      if (!rmErr) deletedObjects += ootdPaths.length;
    }

    const { error: delErr } = await adminClient.from('ootd_posts').delete().in('id', ootdIds);
    if (!delErr) deletedOotds = ootdIds.length;
  }

  // 3. Prune gentle check-ins older than 30 days
  const thirtyDaysAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  await adminClient
    .from('partner_checkins')
    .delete()
    .lte('created_at', thirtyDaysAgoIso);

  // 4. Prune expired non-favorite doodles (starred favorites stay encrypted!)
  await adminClient
    .from('doodles')
    .delete()
    .eq('is_favorite', false)
    .lte('expires_at', nowIso);

  return { deletedClips, deletedOotds, deletedObjects };
}

function asObj(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function cleanStr(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : undefined;
}

function cleanCode(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const cleaned = value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return cleaned.length >= 2 ? cleaned.slice(0, 4) : undefined;
}

function normalizeFlightNum(raw: string): { compact: string; display: string } | null {
  const cleaned = raw.trim().toUpperCase().replace(/[\s-]+/g, '');
  const match = cleaned.match(/^([A-Z]{2}|[A-Z]\d|\d[A-Z]|[A-Z]{3})(\d{1,4})$/);
  if (!match) return null;
  return { compact: `${match[1]}${match[2]}`, display: `${match[1]} ${match[2]}` };
}

function mapAeroDataBoxFlight(raw: unknown, fallbackDisplay: string, nowIso: string): Record<string, unknown> | null {
  const rec = asObj(raw);
  if (!rec) return null;
  const airline = asObj(rec.airline);
  const dep = asObj(rec.departure);
  const arr = asObj(rec.arrival);
  const depAirport = asObj(dep?.airport);
  const arrAirport = asObj(arr?.airport);
  const depTime = asObj(dep?.revisedTime) ?? asObj(dep?.predictedTime) ?? asObj(dep?.scheduledTime);
  const arrTime = asObj(arr?.revisedTime) ?? asObj(arr?.predictedTime) ?? asObj(arr?.scheduledTime);

  return {
    flightNumber: cleanStr(rec.number, 16) ?? fallbackDisplay,
    airline: cleanStr(airline?.name, 48),
    fromCode: cleanCode(depAirport?.iata ?? depAirport?.icao),
    fromCity: cleanStr(depAirport?.municipalityName ?? depAirport?.shortName, 40),
    toCode: cleanCode(arrAirport?.iata ?? arrAirport?.icao),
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
  };
}

function mapAviationstackFlight(raw: unknown, fallbackDisplay: string, nowIso: string): Record<string, unknown> | null {
  const rec = asObj(raw);
  if (!rec) return null;
  const airline = asObj(rec.airline);
  const flight = asObj(rec.flight);
  const dep = asObj(rec.departure);
  const arr = asObj(rec.arrival);
  const rawStatus = cleanStr(rec.flight_status, 32);
  const status = rawStatus
    ? rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1).toLowerCase()
    : undefined;
  const depTime = cleanStr(dep?.estimated ?? dep?.scheduled, 40);
  const arrTime = cleanStr(arr?.estimated ?? arr?.scheduled, 40);

  return {
    flightNumber: cleanStr(flight?.iata ?? flight?.icao, 16) ?? fallbackDisplay,
    airline: cleanStr(airline?.name, 48),
    fromCode: cleanCode(dep?.iata ?? dep?.icao),
    fromCity: cleanStr(dep?.airport, 40),
    toCode: cleanCode(arr?.iata ?? arr?.icao),
    toCity: cleanStr(arr?.airport, 40),
    departIso: depTime,
    arriveIso: arrTime,
    departLocal: depTime,
    arriveLocal: arrTime,
    departTerminal: cleanStr(dep?.terminal, 12),
    departGate: cleanStr(dep?.gate, 12),
    arriveTerminal: cleanStr(arr?.terminal, 12),
    arriveGate: cleanStr(arr?.gate, 12),
    status,
    lastPulledAt: nowIso,
  };
}

const PROMPT_BODIES = [
  'Time for a quick 2–4s clip?',
  'Little moment check-in — whenever you are free.',
  'Say hi to your partner with a quick clip.',
  'Ready for a cozy snapshot of your hour?',
];

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
  const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
  const vapidSubject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:kristance@example.com';
  const cronSecret = Deno.env.get('CRON_SECRET') ?? '';

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server missing Supabase environment variables.' }, 500);
  }

  let action = 'hourly_tick';
  let eventName = '';
  let eventDetail = '';
  let flightNumberInput = '';
  let flightDateInput = '';
  try {
    const body = (await req.json()) as {
      action?: string;
      event?: string;
      detail?: string;
      flightNumber?: string;
      date?: string;
    };
    if (body && typeof body.action === 'string') {
      action = body.action;
    }
    if (body && typeof body.event === 'string') {
      eventName = body.event;
    }
    if (body && typeof body.detail === 'string') {
      eventDetail = body.detail.trim();
    }
    if (body && typeof body.flightNumber === 'string') {
      flightNumberInput = body.flightNumber;
    }
    if (body && typeof body.date === 'string') {
      flightDateInput = body.date.trim();
    }
  } catch {
    // Allow empty POST body to default to hourly_tick
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (action === 'test_me') {
    if (!vapidPublicKey || !vapidPrivateKey) {
      return jsonResponse({ error: 'VAPID keys are not configured in Supabase secrets yet.' }, 500);
    }
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

    const authHeader = req.headers.get('Authorization') ?? '';
    const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!jwt) {
      return jsonResponse({ error: 'Missing Authorization bearer token.' }, 401);
    }

    const { data: userData, error: userErr } = await adminClient.auth.getUser(jwt);
    if (userErr || !userData.user) {
      return jsonResponse({ error: 'Invalid or expired session.' }, 401);
    }

    const { data: subs, error: subsErr } = await adminClient
      .from('push_subscriptions')
      .select('id, user_id, endpoint, p256dh, auth')
      .eq('user_id', userData.user.id);

    if (subsErr) {
      return jsonResponse({ error: subsErr.message }, 500);
    }

    if (!subs || subs.length === 0) {
      return jsonResponse({ error: 'No push subscription saved for this iPhone yet. Tap Enable Prompts first.' }, 400);
    }

    const stats = await sendToSubscriptions(adminClient, subs as PushSubRow[], {
      title: 'Kristance',
      body: 'Hourly prompts are connected!',
      tag: 'kristance-test',
    });

    return jsonResponse({ ok: true, ...stats });
  }

  if (action === 'notify_partner') {
    if (!vapidPublicKey || !vapidPrivateKey) {
      return jsonResponse({ error: 'VAPID keys are not configured.' }, 500);
    }
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

    const authHeader = req.headers.get('Authorization') ?? '';
    const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!jwt) {
      return jsonResponse({ error: 'Missing Authorization bearer token.' }, 401);
    }

    const { data: userData, error: userErr } = await adminClient.auth.getUser(jwt);
    if (userErr || !userData.user) {
      return jsonResponse({ error: 'Invalid or expired session.' }, 401);
    }

    const validEvents = new Set([
      'new_clip',
      'new_ootd',
      'clip_reaction',
      'ootd_reaction',
      'check_in',
      'daily_question',
      'doodle',
      'watch_queue',
      'watch_pick',
      'memory_map',
      'pet_care',
      'visit_update',
      'quick_nudge',
      'capsule',
    ]);
    if (!validEvents.has(eventName)) {
      return jsonResponse({ error: `Invalid partner notification event: ${eventName}` }, 400);
    }

    const callerId = userData.user.id;
    const { data: callerProfile, error: callerErr } = await adminClient
      .from('profiles')
      .select('id, display_name, couple_id')
      .eq('id', callerId)
      .maybeSingle();

    if (callerErr || !callerProfile || !callerProfile.couple_id) {
      return jsonResponse({ ok: true, skipped: 'not_paired', sent: 0 });
    }

    const { data: coupleRow, error: coupleErr } = await adminClient
      .from('couples')
      .select('id, partner_a_id, partner_b_id, status')
      .eq('id', callerProfile.couple_id)
      .maybeSingle();

    if (coupleErr || !coupleRow || coupleRow.status !== 'paired') {
      return jsonResponse({ ok: true, skipped: 'not_paired', sent: 0 });
    }

    const partnerId =
      coupleRow.partner_a_id === callerId ? coupleRow.partner_b_id : coupleRow.partner_a_id;
    if (!partnerId) {
      return jsonResponse({ ok: true, skipped: 'no_partner', sent: 0 });
    }

    const { data: partnerProfile, error: partnerErr } = await adminClient
      .from('profiles')
      .select('id, timezone, wake_hour, sleep_hour, prompts_paused, prompts_paused_until, last_checkin_push_at')
      .eq('id', partnerId)
      .maybeSingle();

    if (partnerErr || !partnerProfile) {
      return jsonResponse({ ok: true, skipped: 'no_partner', sent: 0 });
    }

    const now = new Date();
    const nowMs = now.getTime();
    // Partner-initiated warmth bypasses hourly clip reminder pause; only quiet hours suppress lock-screen pings.
    const { localHour } = getLocalClockInTimezone(now, partnerProfile.timezone);
    const wakingHours = getActiveWakingHours(partnerProfile.wake_hour, partnerProfile.sleep_hour);
    if (!wakingHours.includes(localHour)) {
      return jsonResponse({ ok: true, skipped: 'quiet_hours', sent: 0 });
    }

    // Enforce 5-minute soft cooldown on gentle check-in pushes so rapid back-and-forth hugs still deliver
    if (eventName === 'check_in' && partnerProfile.last_checkin_push_at) {
      const lastPushMs = new Date(partnerProfile.last_checkin_push_at).getTime();
      if (!Number.isNaN(lastPushMs) && nowMs - lastPushMs < 5 * 60 * 1000) {
        return jsonResponse({ ok: true, skipped: 'cooldown', sent: 0 });
      }
    }

    const { data: partnerSubs, error: subErr } = await adminClient
      .from('push_subscriptions')
      .select('id, user_id, endpoint, p256dh, auth')
      .eq('user_id', partnerId);

    if (subErr) {
      return jsonResponse({ error: subErr.message }, 500);
    }

    if (!partnerSubs || partnerSubs.length === 0) {
      return jsonResponse({ ok: true, skipped: 'no_subscription', sent: 0 });
    }

    const senderName =
      typeof callerProfile.display_name === 'string' && callerProfile.display_name.trim()
        ? callerProfile.display_name.trim()
        : 'Your partner';

    const checkinBodies: Record<string, string> = {
      miss_you: `${senderName} is missing you ♥`,
      thinking: `${senderName} is thinking of you ✨`,
      rough_day: `${senderName} is having a rough day — send hugs`,
      proud: `${senderName} is proud of you`,
      sweet_dreams: `${senderName} wished you sweet dreams 🌙`,
      hug_back: `${senderName} sent hugs back ♥`,
    };
    const stamp = Math.floor(nowMs / 1000);

    const payload =
      eventName === 'new_clip'
        ? { title: 'Kristance', body: `${senderName} shared a new clip`, tag: 'kristance-partner-clip' }
        : eventName === 'new_ootd'
          ? { title: 'Kristance', body: `${senderName} posted today's fit`, tag: 'kristance-partner-ootd' }
          : eventName === 'clip_reaction'
            ? { title: 'Kristance', body: `${senderName} reacted to your clip`, tag: 'kristance-partner-clip-react' }
            : eventName === 'ootd_reaction'
              ? { title: 'Kristance', body: `${senderName} loved your fit`, tag: 'kristance-partner-ootd-react' }
              : eventName === 'daily_question'
                ? { title: 'Kristance', body: `${senderName} answered today's question — open to unseal`, tag: 'kristance-partner-question' }
                : eventName === 'doodle'
                  ? { title: 'Kristance', body: `${senderName} drew you a doodle`, tag: `kristance-partner-doodle-${stamp}` }
                  : eventName === 'watch_queue'
                    ? { title: 'Kristance', body: `${senderName} added to your watch & listen list`, tag: 'kristance-partner-queue' }
                    : eventName === 'watch_pick'
                      ? { title: 'Kristance', body: `${senderName} spun tonight's watch pick`, tag: 'kristance-partner-watch-pick' }
                      : eventName === 'memory_map'
                        ? { title: 'Kristance', body: `${senderName} pinned a spot on your memory map`, tag: 'kristance-partner-map' }
                        : eventName === 'pet_care'
                          ? { title: 'Kristance', body: `${senderName} checked in on the plushies`, tag: 'kristance-partner-pets' }
                          : eventName === 'visit_update'
                            ? { title: 'Kristance', body: `${senderName} updated your next visit`, tag: 'kristance-partner-visit' }
                            : eventName === 'quick_nudge'
                              ? { title: 'Kristance', body: `${senderName} poked you in Kristance ♥`, tag: `kristance-partner-nudge-${stamp}` }
                              : eventName === 'capsule'
                                ? { title: 'Kristance', body: `${senderName} sealed an Open-When capsule for you 💌`, tag: `kristance-partner-capsule-${stamp}` }
                                : {
                                  title: 'Kristance',
                                  body: checkinBodies[eventDetail] ?? `${senderName} sent you a gentle check-in ♥`,
                                  tag: `kristance-partner-checkin-${stamp}`,
                                };

    const stats = await sendToSubscriptions(adminClient, partnerSubs as PushSubRow[], payload);
    if (eventName === 'check_in' && stats.sent > 0) {
      await adminClient
        .from('profiles')
        .update({ last_checkin_push_at: now.toISOString() })
        .eq('id', partnerId);
    }
    return jsonResponse({ ok: true, ...stats });
  }

  if (action === 'flight_lookup') {
    const authHeader = req.headers.get('Authorization') ?? '';
    const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!jwt) {
      return jsonResponse({ error: 'Missing Authorization bearer token.' }, 401);
    }

    const { data: userData, error: userErr } = await adminClient.auth.getUser(jwt);
    if (userErr || !userData.user) {
      return jsonResponse({ error: 'Invalid or expired session.' }, 401);
    }

    const norm = normalizeFlightNum(flightNumberInput);
    if (!norm) {
      return jsonResponse(
        { error: 'Enter a valid flight number like DL 402 or UA 1842.', code: 'invalid_input' },
        400,
      );
    }

    const lookupDate = flightDateInput || new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(lookupDate)) {
      return jsonResponse(
        { error: 'Pick a valid travel date (YYYY-MM-DD) before pulling flight details.', code: 'invalid_date' },
        400,
      );
    }

    const apiMarketKey = (Deno.env.get('AERODATABOX_APIMARKET_KEY') ?? '').trim();
    const rapidApiKey = (Deno.env.get('AERODATABOX_RAPIDAPI_KEY') ?? '').trim();
    const aviationStackKey = (Deno.env.get('AVIATIONSTACK_API_KEY') ?? '').trim();

    if (!apiMarketKey && !rapidApiKey && !aviationStackKey) {
      return jsonResponse(
        {
          error:
            'Flight lookup key not added yet. Add AERODATABOX_APIMARKET_KEY (free, no card) in Supabase Edge Function Secrets — or enter details manually below.',
          code: 'not_configured',
        },
        501,
      );
    }

    const nowIso = new Date().toISOString();
    let provider = 'aerodatabox_apimarket';
    let upstreamRes: Response;

    try {
      if (apiMarketKey) {
        provider = 'aerodatabox_apimarket';
        upstreamRes = await fetch(
          `https://prod.api.market/api/v1/aedbx/aerodatabox/flights/number/${encodeURIComponent(norm.compact)}/${encodeURIComponent(lookupDate)}?dateLocalRole=Both`,
          {
            method: 'GET',
            headers: {
              'x-api-market-key': apiMarketKey,
              Accept: 'application/json',
            },
          },
        );
      } else if (rapidApiKey) {
        provider = 'aerodatabox_rapidapi';
        upstreamRes = await fetch(
          `https://aerodatabox.p.rapidapi.com/flights/number/${encodeURIComponent(norm.compact)}/${encodeURIComponent(lookupDate)}?dateLocalRole=Both`,
          {
            method: 'GET',
            headers: {
              'x-rapidapi-key': rapidApiKey,
              'x-rapidapi-host': 'aerodatabox.p.rapidapi.com',
              Accept: 'application/json',
            },
          },
        );
      } else {
        provider = 'aviationstack';
        upstreamRes = await fetch(
          `http://api.aviationstack.com/v1/flights?access_key=${encodeURIComponent(aviationStackKey)}&flight_iata=${encodeURIComponent(norm.compact)}`,
          {
            method: 'GET',
            headers: { Accept: 'application/json' },
          },
        );
      }
    } catch {
      return jsonResponse(
        {
          error: 'Could not reach the flight lookup service right now. Enter details manually or try again shortly.',
          code: 'network_error',
        },
        502,
      );
    }

    if (upstreamRes.status === 204 || upstreamRes.status === 404) {
      return jsonResponse(
        {
          error: 'No scheduled flight found for that flight number and date. Double-check the date or enter details manually.',
          code: 'not_found',
        },
        404,
      );
    }
    if (upstreamRes.status === 429) {
      return jsonResponse(
        {
          error: 'Free monthly flight lookup limit reached — you can still edit details manually or tap Live Status.',
          code: 'quota_exceeded',
        },
        429,
      );
    }
    if (upstreamRes.status === 401 || upstreamRes.status === 403) {
      return jsonResponse(
        {
          error: 'Flight API key was rejected — double-check your secret in Supabase Edge Functions.',
          code: 'provider_auth',
        },
        502,
      );
    }
    if (!upstreamRes.ok) {
      return jsonResponse(
        {
          error: `Flight lookup returned HTTP ${upstreamRes.status}. You can still enter details manually below.`,
          code: 'provider_error',
        },
        502,
      );
    }

    let rawJson: unknown = null;
    try {
      rawJson = await upstreamRes.json();
    } catch {
      return jsonResponse(
        {
          error: 'Flight service returned an unreadable response. Try entering details manually.',
          code: 'invalid_response',
        },
        502,
      );
    }

    let mapped: Record<string, unknown> | null = null;
    if (provider === 'aviationstack') {
      const dataObj = asObj(rawJson);
      const list = Array.isArray(dataObj?.data) ? dataObj.data : [];
      const exactMatch = list.find((item) => asObj(item)?.flight_date === lookupDate);
      mapped = mapAviationstackFlight(exactMatch ?? list[0], norm.display, nowIso);
    } else {
      const list = Array.isArray(rawJson) ? rawJson : [];
      const passengerLeg = list.find((item) => asObj(item)?.isCargo !== true);
      mapped = mapAeroDataBoxFlight(passengerLeg ?? list[0], norm.display, nowIso);
    }

    if (!mapped) {
      return jsonResponse(
        {
          error: 'No scheduled flight found for that flight number and date. Double-check the date or enter details manually.',
          code: 'not_found',
        },
        404,
      );
    }

    return jsonResponse({ ok: true, provider, flight: mapped });
  }

  // Scheduled actions require CRON_SECRET
  const providedSecret = req.headers.get('x-cron-secret') ?? '';
  if (!cronSecret || providedSecret !== cronSecret) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  if (action === 'cleanup') {
    const result = await cleanupExpiredMedia(adminClient);
    return jsonResponse({ ok: true, ...result });
  }

  if (action !== 'hourly_tick') {
    return jsonResponse({ error: `Unknown action: ${action}` }, 400);
  }

  if (!vapidPublicKey || !vapidPrivateKey) {
    return jsonResponse({ error: 'VAPID keys are not configured.' }, 500);
  }
  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

  const now = new Date();
  const nowMs = now.getTime();
  const sinceIso = new Date(nowMs - 36 * 60 * 60 * 1000).toISOString();

  const { data: couples } = await adminClient
    .from('couples')
    .select('id')
    .eq('status', 'paired');

  const coupleIds = (couples ?? []).map((c: { id: string }) => c.id);
  if (coupleIds.length === 0) {
    return jsonResponse({ ok: true, prompted: 0, sent: 0, failed: 0, pruned: 0 });
  }

  const { data: profiles } = await adminClient
    .from('profiles')
    .select(
      'id, couple_id, timezone, wake_hour, sleep_hour, prompt_mode, prompts_paused, prompts_paused_until, last_prompted_slot',
    )
    .in('couple_id', coupleIds);

  const { data: allSubs } = await adminClient.from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth');
  const { data: recentClips } = await adminClient
    .from('clips')
    .select('id, user_id, local_date, hour_slot')
    .in('couple_id', coupleIds)
    .gte('recorded_at', sinceIso);

  const subsByUser = new Map<string, PushSubRow[]>();
  for (const sub of (allSubs ?? []) as PushSubRow[]) {
    const list = subsByUser.get(sub.user_id) ?? [];
    list.push(sub);
    subsByUser.set(sub.user_id, list);
  }

  const postedKeys = new Set<string>();
  for (const clip of (recentClips ?? []) as ClipRefRow[]) {
    postedKeys.add(`${clip.user_id}:${clip.local_date}-${clip.hour_slot}`);
  }

  let prompted = 0;
  let totalSent = 0;
  let totalFailed = 0;
  let totalPruned = 0;

  for (const profile of (profiles ?? []) as ProfileRow[]) {
    const userSubs = subsByUser.get(profile.id) ?? [];
    if (userSubs.length === 0) continue;

    const { localDate, localHour } = getLocalClockInTimezone(now, profile.timezone);
    const alreadyPosted = postedKeys.has(`${profile.id}:${localDate}-${localHour}`);

    if (!shouldPromptUser(profile, localDate, localHour, alreadyPosted, nowMs)) {
      continue;
    }

    const bodyText = PROMPT_BODIES[localHour % PROMPT_BODIES.length];
    const stats = await sendToSubscriptions(adminClient, userSubs, {
      title: 'Kristance',
      body: bodyText,
      tag: 'kristance-prompt',
    });

    totalSent += stats.sent;
    totalFailed += stats.failed;
    totalPruned += stats.pruned;

    if (stats.sent > 0) {
      prompted += 1;
      await adminClient
        .from('profiles')
        .update({ last_prompted_slot: `${localDate}-${localHour}` })
        .eq('id', profile.id);
    }
  }

  let cleanup: { deletedClips: number; deletedOotds: number; deletedObjects: number } | undefined;
  if (now.getUTCHours() === 4) {
    cleanup = await cleanupExpiredMedia(adminClient);
  }

  return jsonResponse({
    ok: true,
    prompted,
    sent: totalSent,
    failed: totalFailed,
    pruned: totalPruned,
    ...(cleanup ? { cleanup } : {}),
  });
});
