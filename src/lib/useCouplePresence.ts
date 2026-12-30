import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import type { AppTab } from '../components/BottomTabBar';
import { playCozyHeartbeat } from './cozyAudio';
import { canSendNudgePush, type NudgeKind } from './presence';
import { notifyPartnerActivity } from './pushApi';
import { supabase } from './supabase';

export interface IncomingNudge {
  id: number;
  kind: NudgeKind;
  at: number;
}

interface UseCouplePresenceParams {
  coupleId: string | null;
  myUserId: string | null;
  partnerId: string | null;
  activeTab: AppTab;
  enabled: boolean;
}

function isAppTab(value: unknown): value is AppTab {
  return value === 'today' || value === 'pets' || value === 'together' || value === 'memories';
}

function isNudgeKind(value: unknown): value is NudgeKind {
  return value === 'heart_wave' || value === 'poke' || value === 'kiss' || value === 'squeeze';
}

export function useCouplePresence({
  coupleId,
  myUserId,
  partnerId,
  activeTab,
  enabled,
}: UseCouplePresenceParams) {
  const [partnerOnline, setPartnerOnline] = useState(false);
  const [partnerTab, setPartnerTab] = useState<AppTab | null>(null);
  const [incomingNudge, setIncomingNudge] = useState<IncomingNudge | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const activeTabRef = useRef<AppTab>(activeTab);
  activeTabRef.current = activeTab;
  const partnerOnlineRef = useRef(false);
  partnerOnlineRef.current = partnerOnline;
  const lastPushMsRef = useRef<number | null>(null);
  const nudgeTimerRef = useRef<number | null>(null);
  const subscribedRef = useRef(false);

  useEffect(() => {
    return () => {
      if (nudgeTimerRef.current !== null) window.clearTimeout(nudgeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!enabled || !supabase || !coupleId || !myUserId || !partnerId) {
      setPartnerOnline(false);
      setPartnerTab(null);
      return;
    }

    const channel = supabase.channel(`presence-${coupleId}`, {
      config: {
        presence: { key: myUserId },
        broadcast: { self: false },
      },
    });
    channelRef.current = channel;
    subscribedRef.current = false;

    const readPresence = () => {
      const state = channel.presenceState<Record<string, unknown>>();
      const entries = state[partnerId];
      if (!Array.isArray(entries) || entries.length === 0) {
        setPartnerOnline(false);
        setPartnerTab(null);
        return;
      }
      setPartnerOnline(true);
      const newest = entries[entries.length - 1];
      setPartnerTab(isAppTab(newest?.tab) ? newest.tab : 'today');
    };

    const trackSelf = () => {
      if (!subscribedRef.current || document.visibilityState !== 'visible') return;
      void channel.track({ tab: activeTabRef.current, at: Date.now() }).catch(() => {});
    };

    channel
      .on('presence', { event: 'sync' }, readPresence)
      .on('presence', { event: 'join' }, readPresence)
      .on('presence', { event: 'leave' }, readPresence)
      .on('broadcast', { event: 'nudge' }, (message) => {
        const payload = message.payload as
          | { kind?: unknown; fromUserId?: unknown; at?: unknown }
          | undefined;
        if (!payload || payload.fromUserId !== partnerId) return;
        const kind: NudgeKind = isNudgeKind(payload.kind) ? payload.kind : 'heart_wave';
        const at = typeof payload.at === 'number' ? payload.at : Date.now();
        setIncomingNudge({ id: Date.now() + Math.floor(Math.random() * 1000), kind, at });
        playCozyHeartbeat();
        if (nudgeTimerRef.current !== null) window.clearTimeout(nudgeTimerRef.current);
        nudgeTimerRef.current = window.setTimeout(() => setIncomingNudge(null), 3200);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          subscribedRef.current = true;
          trackSelf();
        }
      });

    const onVisibility = () => {
      if (!subscribedRef.current) return;
      if (document.visibilityState === 'visible') {
        trackSelf();
      } else {
        void channel.untrack().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      subscribedRef.current = false;
      channelRef.current = null;
      document.removeEventListener('visibilitychange', onVisibility);
      void supabase?.removeChannel(channel);
    };
  }, [enabled, coupleId, myUserId, partnerId]);

  useEffect(() => {
    if (!subscribedRef.current || !channelRef.current) return;
    if (document.visibilityState !== 'visible') return;
    void channelRef.current.track({ tab: activeTab, at: Date.now() }).catch(() => {});
  }, [activeTab]);

  const sendLiveNudge = useCallback(
    (kind: NudgeKind = 'heart_wave') => {
      if (!myUserId) return;
      playCozyHeartbeat();
      if (channelRef.current && subscribedRef.current) {
        void channelRef.current
          .send({
            type: 'broadcast',
            event: 'nudge',
            payload: { kind, fromUserId: myUserId, at: Date.now() },
          })
          .catch(() => {});
      }
      if (!partnerOnlineRef.current && canSendNudgePush(lastPushMsRef.current)) {
        lastPushMsRef.current = Date.now();
        void notifyPartnerActivity('quick_nudge');
      }
    },
    [myUserId],
  );

  const dismissIncomingNudge = useCallback(() => {
    if (nudgeTimerRef.current !== null) {
      window.clearTimeout(nudgeTimerRef.current);
      nudgeTimerRef.current = null;
    }
    setIncomingNudge(null);
  }, []);

  return {
    partnerOnline,
    partnerTab,
    incomingNudge,
    sendLiveNudge,
    dismissIncomingNudge,
  };
}
