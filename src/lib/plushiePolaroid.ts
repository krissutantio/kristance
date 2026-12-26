/**
 * Renders the 10-kid plushie room SVG into a high-resolution 1080x1260 Polaroid PNG.
 */
function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function renderPolaroidPngBlob(params: {
  svgElement: SVGSVGElement;
  caption: string;
  subCaption: string;
}): Promise<Blob> {
  const { svgElement, caption, subCaption } = params;

  const serializer = new XMLSerializer();
  let svgMarkup = serializer.serializeToString(svgElement);
  if (!svgMarkup.includes('xmlns="http://www.w3.org/2000/svg"')) {
    svgMarkup = svgMarkup.replace(
      '<svg',
      '<svg xmlns="http://www.w3.org/2000/svg"',
    );
  }

  const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not render group photo image.'));
      el.src = svgUrl;
    });

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await document.fonts.ready.catch(() => {});
    }

    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1260;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable on this device.');

    // Warm Polaroid paper backdrop
    ctx.fillStyle = '#FAF6F0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle paper frame border
    ctx.strokeStyle = '#E6DACB';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

    // Draw room portrait inside rounded photo frame
    const px = 54;
    const py = 54;
    const pw = 972;
    const ph = 734;
    ctx.save();
    drawRoundedRect(ctx, px, py, pw, ph, 18);
    ctx.clip();
    ctx.drawImage(img, px, py, pw, ph);
    ctx.restore();

    ctx.strokeStyle = 'rgba(45, 36, 32, 0.08)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, px, py, pw, ph, 18);
    ctx.stroke();

    // Handwritten caption on Polaroid chin
    const cleanCaption = caption.trim() || 'Our Cozy Crew';
    ctx.fillStyle = '#2D2420';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let fontSize = 58;
    ctx.font = `600 ${fontSize}px "Caveat", cursive`;
    while (fontSize > 34 && ctx.measureText(cleanCaption).width > pw - 40) {
      fontSize -= 2;
      ctx.font = `600 ${fontSize}px "Caveat", cursive`;
    }
    ctx.fillText(cleanCaption, canvas.width / 2, 926);

    // Theme + date subtitle
    if (subCaption.trim()) {
      ctx.fillStyle = '#756760';
      ctx.font =
        '600 26px -apple-system, BlinkMacSystemFont, "SF Pro Rounded", system-ui, sans-serif';
      ctx.fillText(subCaption.trim(), canvas.width / 2, 1004);
    }

    // Quiet bottom keepsake mark
    ctx.fillStyle = '#9C8E85';
    ctx.font =
      '600 22px -apple-system, BlinkMacSystemFont, "SF Pro Rounded", system-ui, sans-serif';
    ctx.fillText('Kristance · 10 cozy kids', canvas.width / 2, 1185);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/png'),
    );
    if (!pngBlob) throw new Error('Could not export Polaroid PNG.');
    return pngBlob;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
