// Kristance Step 3 Edge Function: Hourly Web Push Prompts & 30-Day Media Cleanup
// Deploy with: supabase functions deploy kristance-scheduler --no-verify-jwt
// (This function enforces its own auth: JWT for "test_me", CRON_SECRET for "hourly_tick" & "cleanup".)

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
  try {
    const body = (await req.json()) as { action?: string; event?: string };
    if (body && typeof body.action === 'string') {
      action = body.action;
    }
    if (body && typeof body.event === 'string') {
      eventName = body.event;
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
      'memory_map',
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
    if (partnerProfile.prompts_paused) {
      return jsonResponse({ ok: true, skipped: 'paused', sent: 0 });
    }
    if (partnerProfile.prompts_paused_until) {
      const untilMs = new Date(partnerProfile.prompts_paused_until).getTime();
      if (!Number.isNaN(untilMs) && untilMs > nowMs) {
        return jsonResponse({ ok: true, skipped: 'paused', sent: 0 });
      }
    }

    const { localHour } = getLocalClockInTimezone(now, partnerProfile.timezone);
    const wakingHours = getActiveWakingHours(partnerProfile.wake_hour, partnerProfile.sleep_hour);
    if (!wakingHours.includes(localHour)) {
      return jsonResponse({ ok: true, skipped: 'quiet_hours', sent: 0 });
    }

    // Enforce 30-minute soft cooldown on gentle check-in pushes so lock screens stay calm
    if (eventName === 'check_in' && partnerProfile.last_checkin_push_at) {
      const lastPushMs = new Date(partnerProfile.last_checkin_push_at).getTime();
      if (!Number.isNaN(lastPushMs) && nowMs - lastPushMs < 30 * 60 * 1000) {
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

    const payload =
      eventName === 'new_clip'
        ? { title: 'Kristance', body: `${senderName} shared a new hourly clip`, tag: 'kristance-partner-clip' }
        : eventName === 'new_ootd'
          ? { title: 'Kristance', body: `${senderName} posted today's outfit`, tag: 'kristance-partner-ootd' }
          : eventName === 'clip_reaction'
            ? { title: 'Kristance', body: `${senderName} reacted to a clip`, tag: 'kristance-partner-reaction' }
            : eventName === 'ootd_reaction'
              ? { title: 'Kristance', body: `${senderName} reacted to an outfit`, tag: 'kristance-partner-reaction' }
              : eventName === 'daily_question'
                ? { title: 'Kristance', body: `${senderName} answered today's question`, tag: 'kristance-partner-question' }
                : eventName === 'doodle'
                  ? { title: 'Kristance', body: `${senderName} left you a doodle`, tag: 'kristance-partner-doodle' }
                  : eventName === 'watch_queue'
                    ? { title: 'Kristance', body: `${senderName} added to your watch & listen queue`, tag: 'kristance-partner-queue' }
                    : eventName === 'memory_map'
                      ? { title: 'Kristance', body: `${senderName} pinned a spot on your memory map`, tag: 'kristance-partner-map' }
                      : { title: 'Kristance', body: `${senderName} sent a gentle check-in`, tag: 'kristance-partner-checkin' };

    const stats = await sendToSubscriptions(adminClient, partnerSubs as PushSubRow[], payload);
    if (eventName === 'check_in' && stats.sent > 0) {
      await adminClient
        .from('profiles')
        .update({ last_checkin_push_at: now.toISOString() })
        .eq('id', partnerId);
    }
    return jsonResponse({ ok: true, ...stats });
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
