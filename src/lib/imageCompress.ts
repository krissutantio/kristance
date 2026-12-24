/**
 * Client-side JPEG compression for Outfit of the Day photos.
 * Keeps encrypted OOTDs around ~100–200 KB so Option B favorites stay tiny inside 1 GB free storage.
 */

export interface CompressedImage {
  blob: Blob;
  width: number;
  height: number;
}

const TARGET_MAX_BYTES = 220 * 1024;

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not compress image.'));
      },
      'image/jpeg',
      quality,
    );
  });
}

async function decodeImage(file: File): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        close: () => bitmap.close(),
      };
    } catch {
      // Fall back to <img> decoding below
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read that photo file.'));
      el.src = url;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      close: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

export async function compressImageToJpeg(
  file: File,
  maxDimension = 1080,
): Promise<CompressedImage> {
  const decoded = await decodeImage(file);
  try {
    const scale = Math.min(1, maxDimension / Math.max(decoded.width, decoded.height));
    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not prepare image canvas.');

    decoded.draw(ctx, width, height);

    let blob = await canvasToBlob(canvas, 0.78);
    if (blob.size > TARGET_MAX_BYTES) {
      blob = await canvasToBlob(canvas, 0.62);
    }

    return { blob, width, height };
  } finally {
    decoded.close();
  }
}
