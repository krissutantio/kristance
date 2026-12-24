import { useEffect, useState } from 'react';
import { loadDecryptedMediaBlob, warmMediaCache } from '../lib/clipsApi';
import { formatBytes, saveBlobToDevice } from '../lib/media';
import { deleteOotdPost, deleteOotdReaction, sendOotdReaction, toggleOotdFavorite } from '../lib/ootdApi';
import { formatError, type OotdPostRow, type OotdReactionRow, type Profile } from '../lib/supabase';
import { notifyPartnerActivity } from '../lib/pushApi';
import { daysUntilExpiry } from '../lib/timeline';
import { Portal } from './Portal';

export interface DecryptedOotdReaction {
  row: OotdReactionRow;
  content: string;
}

interface OotdViewerModalProps {
  post: OotdPostRow;
  captionText: string | null;
  reactions: DecryptedOotdReaction[];
  posterName: string;
  myProfile: Profile;
  partnerProfile: Profile | null;
  coupleId: string;
  aesKey: CryptoKey;
  onFavoriteChanged: (updated: OotdPostRow) => void;
  onReactionAdded: (row: OotdReactionRow) => void;
  onReactionDeleted: (reactionId: string) => void;
  onDeleted: (postId: string) => void;
  onClose: () => void;
}

const OOTD_EMOJIS = ['😍', '🔥', '🥹', '✨', '💖', '👏'];
const QUICK_NOTES = ['wear this when I see you', 'love this fit!'];

export function OotdViewerModal({
  post,
  captionText,
  reactions,
  posterName,
  myProfile,
  partnerProfile,
  coupleId,
  aesKey,
  onFavoriteChanged,
  onReactionAdded,
  onReactionDeleted,
  onDeleted,
  onClose,
}: OotdViewerModalProps) {
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [loading, setLoading] = useState(true);
  const [noteDraft, setNoteDraft] = useState('');
  const [busyFav, setBusyFav] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let url: string | null = null;
    setLoading(true);
    setError(null);

    loadDecryptedMediaBlob({
      storagePath: post.storage_path,
      iv: post.media_iv,
      mimeType: post.mime_type || 'image/jpeg',
      aesKey,
    })
      .then(({ blob, fromCache: hit }) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setPhotoBlob(blob);
        setPhotoUrl(url);
        setFromCache(hit);
      })
      .catch((err) => {
        if (active) setError(formatError(err, 'Could not decrypt this photo.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [post.id, post.storage_path, post.media_iv, post.mime_type, aesKey]);

  const handleToggleFav = async () => {
    setError(null);
    setBusyFav(true);
    try {
      const nextFav = !post.is_favorite;
      const updated = await toggleOotdFavorite(post.id, nextFav);
      if (nextFav) {
        void warmMediaCache([post.storage_path]);
      }
      onFavoriteChanged(updated);
    } catch (err) {
      setError(formatError(err, 'Could not update favorite.'));
    } finally {
      setBusyFav(false);
    }
  };

  const handleSendReaction = async (kind: 'emoji' | 'note', content: string) => {
    const trimmed = content.trim();
    if (!trimmed) return;
    setError(null);
    try {
      const created = await sendOotdReaction({
        postId: post.id,
        coupleId,
        userId: myProfile.id,
        aesKey,
        kind,
        content: trimmed,
      });
      if (kind === 'note') setNoteDraft('');
      onReactionAdded(created);
      void notifyPartnerActivity('ootd_reaction');
    } catch (err) {
      setError(formatError(err, 'Could not send reaction.'));
    }
  };

  const handleRemoveReaction = async (id: string) => {
    setError(null);
    try {
      await deleteOotdReaction(id);
      onReactionDeleted(id);
    } catch (err) {
      setError(formatError(err, 'Could not remove reaction.'));
    }
  };

  const handleSave = async () => {
    if (!photoBlob) return;
    setStatusMsg(null);
    const outcome = await saveBlobToDevice(photoBlob, `kristance-ootd-${post.local_date}.jpg`);
    if (outcome === 'shared') {
      setStatusMsg('Opened Share Sheet — tap "Save Image" to add to Photos.');
    } else if (outcome === 'downloaded') {
      setStatusMsg('Saved image to device.');
    }
  };

  const handleDelete = async () => {
    setError(null);
    setDeleting(true);
    try {
      await deleteOotdPost(post);
      onDeleted(post.id);
    } catch (err) {
      setError(formatError(err, 'Could not delete outfit photo.'));
      setDeleting(false);
    }
  };

  const daysLeft = daysUntilExpiry(post.expires_at);
  const emojiReactions = reactions.filter((r) => r.row.kind === 'emoji');
  const noteReactions = reactions.filter((r) => r.row.kind === 'note');

  return (
    <Portal>
      <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="View outfit">
        <div className="sheet-shell">
          <header className="ios-topbar">
            <button type="button" className="icon-btn" onClick={onClose}>
              ‹ Back
            </button>
            <div style={{ flex: '1 1 auto', minWidth: 0, textAlign: 'right' }}>
              <h2 className="ios-topbar-title" style={{ fontSize: 17 }}>{posterName}&apos;s Fit</h2>
              <p className="ios-topbar-sub">
                {post.local_date} · {formatBytes(post.size_bytes)} ·{' '}
                {post.is_favorite ? 'Kept encrypted' : `${daysLeft}d left`}
                {fromCache ? ' · cached' : ''}
              </p>
            </div>
          </header>

        <div className="ios-content">
          {error && <div className="notice notice-danger">{error}</div>}
          {statusMsg && <div className="notice notice-sage">{statusMsg}</div>}

          <div className="photo-frame">
            {loading && <div className="video-loading-overlay">Decrypting photo...</div>}
            {photoUrl && <img src={photoUrl} alt={`${posterName} outfit`} />}
          </div>

          <div className="btn-row">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!photoBlob}
              onClick={() => void handleSave()}
            >
              Save to iPhone
            </button>
            {!confirmDelete ? (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ color: 'var(--danger)' }}
                onClick={() => setConfirmDelete(true)}
              >
                Delete
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-danger"
                disabled={deleting}
                onClick={() => void handleDelete()}
              >
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            )}
          </div>

          <button
            type="button"
            className={`btn btn-full ${post.is_favorite ? 'fav-active-btn' : 'btn-secondary'}`}
            disabled={busyFav}
            onClick={() => void handleToggleFav()}
          >
            {post.is_favorite ? '★ Favorited · Kept encrypted forever' : '☆ Star to Keep in Favorites'}
          </button>

          {captionText && (
            <div className="card" style={{ padding: '12px 14px' }}>
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.4 }}>{captionText}</p>
            </div>
          )}

          <section className="card" style={{ gap: 10 }}>
            <h3 className="card-title" style={{ fontSize: 15 }}>React</h3>
            <div className="emoji-bar">
              {OOTD_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="emoji-btn"
                  onClick={() => void handleSendReaction('emoji', emoji)}
                >
                  {emoji}
                </button>
              ))}
            </div>

            {emojiReactions.length > 0 && (
              <div className="reaction-chips">
                {emojiReactions.map(({ row, content }) => {
                  const isMine = row.user_id === myProfile.id;
                  const who = isMine ? 'You' : partnerProfile?.display_name ?? 'Partner';
                  return (
                    <button
                      key={row.id}
                      type="button"
                      className={`reaction-chip ${isMine ? 'mine' : ''}`}
                      onClick={() => {
                        if (isMine) void handleRemoveReaction(row.id);
                      }}
                    >
                      <span>{content}</span>
                      <span className="reaction-who">{who}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="divider-line" />

            <div className="pill-group">
              {QUICK_NOTES.map((text) => (
                <button
                  key={text}
                  type="button"
                  className="quick-note-chip"
                  onClick={() => void handleSendReaction('note', text)}
                >
                  “{text}”
                </button>
              ))}
            </div>

            <form
              className="todo-add-row"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendReaction('note', noteDraft);
              }}
            >
              <input
                type="text"
                className="text-input-plain"
                placeholder="Write a short note..."
                maxLength={120}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
              />
              <button type="submit" className="record-pill-btn" disabled={!noteDraft.trim()}>
                Send
              </button>
            </form>

            {noteReactions.length > 0 && (
              <div className="voice-list">
                {noteReactions.map(({ row, content }) => {
                  const isMine = row.user_id === myProfile.id;
                  const who = isMine ? myProfile.display_name : partnerProfile?.display_name ?? 'Partner';
                  return (
                    <div key={row.id} className="voice-item" style={{ gap: 4 }}>
                      <div className="ping-meta">
                        <strong>{who}</strong>
                        {isMine && (
                          <button
                            type="button"
                            className="link-btn danger"
                            onClick={() => void handleRemoveReaction(row.id)}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <span style={{ fontSize: 14 }}>{content}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
    </Portal>
  );
}
