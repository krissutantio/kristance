/**
 * Pure Open-When Capsules helpers (zero DOM dependencies).
 * Stored inside the existing, never-pruned `public.encrypted_pings` table (zero SQL migrations).
 */

export interface CapsulePreset {
  id: string;
  label: string;
}

export const CAPSULE_PRESETS: CapsulePreset[] = [
  { id: 'miss_me', label: 'Open when you miss me' },
  { id: 'rough_day', label: 'Open on a rough day' },
  { id: 'cant_sleep', label: "Open when you can't sleep" },
  { id: 'before_flight', label: 'Open before our next flight' },
  { id: 'special_day', label: 'Open on a special day' },
  { id: 'custom', label: 'Open when…' },
];

export interface OpenWhenCapsulePayload {
  v: 1;
  kind: 'capsule';
  title: string;
  promptId?: string;
  message: string;
  unlockAt?: string | null;
  photoPath?: string;
  photoIv?: string;
  photoMime?: string;
}

export function encodeCapsulePayload(payload: OpenWhenCapsulePayload): string {
  const clean: OpenWhenCapsulePayload = {
    v: 1,
    kind: 'capsule',
    title: payload.title.trim().slice(0, 120) || 'Open when you miss me',
    message: payload.message.trim().slice(0, 2000),
    ...(payload.promptId ? { promptId: String(payload.promptId).slice(0, 32) } : {}),
    ...(payload.unlockAt ? { unlockAt: String(payload.unlockAt).trim() } : {}),
    ...(payload.photoPath && payload.photoIv
      ? {
          photoPath: String(payload.photoPath),
          photoIv: String(payload.photoIv),
          photoMime: String(payload.photoMime || 'image/jpeg'),
        }
      : {}),
  };
  return JSON.stringify(clean);
}

export function decodeCapsulePayload(raw: string): OpenWhenCapsulePayload | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<OpenWhenCapsulePayload>;
    if (!parsed || typeof parsed !== 'object' || parsed.kind !== 'capsule') return null;
    if (typeof parsed.title !== 'string' || typeof parsed.message !== 'string') return null;
    const title = parsed.title.trim();
    const message = parsed.message.trim();
    if (!title && !message) return null;
    return {
      v: 1,
      kind: 'capsule',
      title: title || 'Open when you miss me',
      message,
      ...(typeof parsed.promptId === 'string' ? { promptId: parsed.promptId } : {}),
      ...(typeof parsed.unlockAt === 'string' && parsed.unlockAt.trim()
        ? { unlockAt: parsed.unlockAt.trim() }
        : { unlockAt: null }),
      ...(typeof parsed.photoPath === 'string' &&
      parsed.photoPath &&
      typeof parsed.photoIv === 'string' &&
      parsed.photoIv
        ? {
            photoPath: parsed.photoPath,
            photoIv: parsed.photoIv,
            photoMime:
              typeof parsed.photoMime === 'string' && parsed.photoMime
                ? parsed.photoMime
                : 'image/jpeg',
          }
        : {}),
    };
  } catch {
    return null;
  }
}

export function isCapsuleUnlocked(
  payload: Pick<OpenWhenCapsulePayload, 'unlockAt'>,
  nowMs: number = Date.now(),
): boolean {
  if (!payload.unlockAt) return true;
  const unlockMs = Date.parse(payload.unlockAt);
  if (!Number.isFinite(unlockMs)) return true;
  return nowMs >= unlockMs;
}

export function formatCapsuleCountdown(
  unlockAt: string | null | undefined,
  nowMs: number = Date.now(),
): string {
  if (!unlockAt) return 'Ready to unseal';
  const unlockMs = Date.parse(unlockAt);
  if (!Number.isFinite(unlockMs) || nowMs >= unlockMs) return 'Ready to unseal';

  const diffMs = unlockMs - nowMs;
  const diffHours = diffMs / 3_600_000;
  if (diffHours < 1) return 'Unlocks in <1h';
  if (diffHours < 24) return `Unlocks in ${Math.ceil(diffHours)}h`;
  const diffDays = Math.ceil(diffMs / 86_400_000);
  if (diffDays <= 14) return `Unlocks in ${diffDays}d`;

  const dateLabel = new Date(unlockMs).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  return `Unlocks ${dateLabel}`;
}

export interface SortableCapsuleItem {
  id: string;
  senderId: string;
  createdAt: string;
  payload: OpenWhenCapsulePayload;
}

export function sortCapsules<T extends SortableCapsuleItem>(
  items: T[],
  currentUserId: string,
  openedIds: Set<string>,
  nowMs: number = Date.now(),
): T[] {
  const rank = (item: T): number => {
    const unlocked = isCapsuleUnlocked(item.payload, nowMs);
    const isOpened = openedIds.has(item.id);
    const isFromPartner = item.senderId !== currentUserId;
    if (isFromPartner && unlocked && !isOpened) return 0; // Ready to break seal!
    if (!unlocked) return 1; // Time-locked
    return 2; // Opened or self-sent unlocked
  };

  return [...items].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    if (ra === 1) {
      const ua = a.payload.unlockAt ? Date.parse(a.payload.unlockAt) : Number.MAX_SAFE_INTEGER;
      const ub = b.payload.unlockAt ? Date.parse(b.payload.unlockAt) : Number.MAX_SAFE_INTEGER;
      if (Number.isFinite(ua) && Number.isFinite(ub) && ua !== ub) return ua - ub;
    }
    const ta = Date.parse(a.createdAt) || 0;
    const tb = Date.parse(b.createdAt) || 0;
    return tb - ta;
  });
}

export function buildCapsulePhotoStoragePath(coupleId: string, fileId: string): string {
  return `${coupleId}/capsules/${fileId}.enc`;
}
