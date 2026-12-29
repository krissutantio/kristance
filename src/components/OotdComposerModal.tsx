import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { playCozyShutter } from '../lib/cozyAudio';
import { compressImageToJpeg } from '../lib/imageCompress';
import { formatBytes } from '../lib/media';
import { uploadEncryptedOotd } from '../lib/ootdApi';
import { formatError, type OotdPostRow } from '../lib/supabase';
import { IosSheet } from './IosSheet';
import { ModalHeader } from './ModalHeader';

interface OotdComposerModalProps {
  file: File;
  coupleId: string;
  userId: string;
  aesKey: CryptoKey;
  localDate: string;
  onPosted: (post: OotdPostRow) => void;
  onClose: () => void;
}

export function OotdComposerModal({
  file,
  coupleId,
  userId,
  aesKey,
  localDate,
  onPosted,
  onClose,
}: OotdComposerModalProps) {
  const [compressedBlob, setCompressedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dims, setDims] = useState<{ width: number; height: number } | null>(null);
  const [caption, setCaption] = useState('');
  const [compressing, setCompressing] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let url: string | null = null;
    setCompressing(true);
    setError(null);

    compressImageToJpeg(file, 1080)
      .then(({ blob, width, height }) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setCompressedBlob(blob);
        setPreviewUrl(url);
        setDims({ width, height });
      })
      .catch((err) => {
        if (active) setError(formatError(err, 'Could not prepare this photo.'));
      })
      .finally(() => {
        if (active) setCompressing(false);
      });

    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  const handlePost = async () => {
    if (!compressedBlob) return;
    setError(null);
    setUploading(true);
    try {
      const post = await uploadEncryptedOotd({
        coupleId,
        userId,
        aesKey,
        blob: compressedBlob,
        localDate,
        caption,
      });
      playCozyShutter();
      onPosted(post);
    } catch (err) {
      setError(formatError(err, 'Could not upload outfit photo.'));
      setUploading(false);
    }
  };

  return (
    <IosSheet
      ariaLabel="Post outfit of the day"
      dismissible={!uploading}
      onClose={onClose}
      header={
        <ModalHeader
          title="Outfit of the Day"
          subtitle={
            compressedBlob
              ? `${formatBytes(compressedBlob.size)}${dims ? ` · ${dims.width}×${dims.height}` : ''} · Encrypted`
              : 'Compressing photo...'
          }
          leftLabel="Cancel"
          leftIcon="close"
          leftDisabled={uploading}
          onLeftClick={onClose}
        />
      }
    >
      {error && <div className="notice notice-danger">{error}</div>}

      <div className="photo-frame">
        {compressing && <div className="video-loading-overlay">Compressing...</div>}
        {previewUrl && <img src={previewUrl} alt="Outfit preview" />}
      </div>

      <label className="field-label">
        Caption (optional, encrypted)
        <input
          type="text"
          className="text-input-plain"
          placeholder="Cozy sweater weather today..."
          maxLength={140}
          value={caption}
          disabled={uploading}
          onChange={(e) => setCaption(e.target.value)}
        />
      </label>

      <button
        type="button"
        className="btn btn-primary btn-full"
        disabled={compressing || !compressedBlob || uploading}
        onClick={() => void handlePost()}
      >
        <Send size={16} strokeWidth={2.1} aria-hidden="true" />
        <span>{uploading ? 'Encrypting & Posting...' : 'Encrypt & Post Outfit'}</span>
      </button>
    </IosSheet>
  );
}
