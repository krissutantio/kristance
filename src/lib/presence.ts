/**
 * Pure live presence & ephemeral 1-tap nudge helpers for Wave G.
 * Zero DOM dependencies so Node unit tests can run directly against this module.
 */

export type NudgeKind = 'heart_wave' | 'poke' | 'kiss' | 'squeeze';

export const NUDGE_META: Record<NudgeKind, { label: string; phrase: string; emoji: string }> = {
  heart_wave: { label: 'Heart Wave', phrase: 'sent a heart wave', emoji: '♥' },
  poke: { label: 'Poke', phrase: 'poked you', emoji: '✨' },
  kiss: { label: 'Kiss', phrase: 'sent a quick kiss', emoji: '😘' },
  squeeze: { label: 'Squeeze', phrase: 'sent a warm squeeze', emoji: '🫂' },
};

export const NUDGE_PUSH_COOLDOWN_MS = 3 * 60 * 1000;

export const TAB_DISPLAY_LABELS: Record<'today' | 'pets' | 'together' | 'memories', string> = {
  today: 'Today',
  pets: 'Plushies',
  together: 'Together',
  memories: 'Memories',
};

export function formatPresenceStatus(
  partnerOnline: boolean,
  partnerTab: string | null,
  partnerName: string,
): string | null {
  if (!partnerOnline) return null;
  const name = partnerName.trim() || 'Partner';
  if (
    partnerTab &&
    partnerTab !== 'today' &&
    Object.prototype.hasOwnProperty.call(TAB_DISPLAY_LABELS, partnerTab)
  ) {
    const tabLabel = TAB_DISPLAY_LABELS[partnerTab as keyof typeof TAB_DISPLAY_LABELS];
    return `${name} is in ${tabLabel}`;
  }
  return `${name} is here now`;
}

export function canSendNudgePush(lastPushMs: number | null, nowMs: number = Date.now()): boolean {
  if (lastPushMs === null) return true;
  if (!Number.isFinite(lastPushMs)) return true;
  return nowMs - lastPushMs >= NUDGE_PUSH_COOLDOWN_MS;
}
