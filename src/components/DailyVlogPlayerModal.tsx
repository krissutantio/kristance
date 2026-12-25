import type { ClipReactionRow, ClipRow, Profile } from '../lib/supabase';
import { ClipViewerModal, type DecryptedReaction } from './ClipViewerModal';

interface DailyVlogPlayerModalProps {
  clips: ClipRow[];
  captions: Record<string, string>;
  reactions: Record<string, DecryptedReaction[]>;
  myProfile: Profile;
  partnerProfile: Profile | null;
  coupleId: string;
  aesKey: CryptoKey;
  onReactionAdded: (row: ClipReactionRow) => void;
  onReactionDeleted: (reactionId: string) => void;
  onClipDeleted: (clipId: string) => void;
  onClose: () => void;
}

/**
 * Thin wrapper over the unified Instagram Stories ClipViewerModal so Play All
 * shares the exact same header, 60fps progress bar, hold-to-pause, reactions,
 * replies, and pull/edge-swipe dismissal as tapping a single clip.
 */
export function DailyVlogPlayerModal({
  clips,
  captions,
  reactions,
  myProfile,
  partnerProfile,
  coupleId,
  aesKey,
  onReactionAdded,
  onReactionDeleted,
  onClipDeleted,
  onClose,
}: DailyVlogPlayerModalProps) {
  return (
    <ClipViewerModal
      clips={clips}
      captionsMap={captions}
      reactionsMap={reactions}
      myProfile={myProfile}
      partnerProfile={partnerProfile}
      coupleId={coupleId}
      aesKey={aesKey}
      onReactionAdded={onReactionAdded}
      onReactionDeleted={onReactionDeleted}
      onClipDeleted={onClipDeleted}
      onClose={onClose}
    />
  );
}
