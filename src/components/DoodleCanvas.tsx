import { useCallback, useEffect, useRef } from 'react';
import {
  appendStrokePoint,
  countPayloadPoints,
  getPaperHex,
  getPaperInfo,
  type DoodlePayload,
  type DoodlePoint,
  type DoodleStamp,
  type DoodleStampKind,
  type DoodleStroke,
} from '../lib/doodle';

export type DoodleToolMode = 'draw' | 'stamp' | 'pixel_erase' | 'object_erase';

/**
 * Renders the exact same vector shape used by drawStampOnCanvas so toolbar
 * stamp buttons match what lands on the canvas 1-for-1.
 */
export function DoodleStampPreview({
  kind,
  color = '#D66E63',
  size = 18,
}: {
  kind: DoodleStampKind;
  color?: string;
  size?: number;
}) {
  const r = 90;
  return (
    <svg viewBox="-100 -100 200 200" width={size} height={size} aria-hidden="true">
      {kind === 'heart' && (
        <path
          d={`M 0 ${r * 0.72} C ${-r * 1.15} ${r * 0.05}, ${-r * 0.95} ${-r * 0.9}, 0 ${-r * 0.25} C ${r * 0.95} ${-r * 0.9}, ${r * 1.15} ${r * 0.05}, 0 ${r * 0.72} Z`}
          fill={color}
        />
      )}
      {kind === 'star' && (
        <polygon
          points={Array.from({ length: 10 }, (_, i) => {
            const ang = -Math.PI / 2 + (i * Math.PI) / 5;
            const rad = i % 2 === 0 ? r * 0.95 : r * 0.42;
            return `${(Math.cos(ang) * rad).toFixed(1)},${(Math.sin(ang) * rad).toFixed(1)}`;
          }).join(' ')}
          fill={color}
        />
      )}
      {kind === 'sparkle' && (
        <polygon
          points={Array.from({ length: 8 }, (_, i) => {
            const ang = (i * Math.PI) / 4;
            const rad = i % 2 === 0 ? r * 0.95 : r * 0.24;
            return `${(Math.cos(ang) * rad).toFixed(1)},${(Math.sin(ang) * rad).toFixed(1)}`;
          }).join(' ')}
          fill={color}
        />
      )}
      {kind === 'flower' && (
        <>
          {Array.from({ length: 5 }, (_, i) => {
            const ang = (i * Math.PI * 2) / 5 - Math.PI / 2;
            return (
              <circle
                key={i}
                cx={Math.cos(ang) * r * 0.44}
                cy={Math.sin(ang) * r * 0.44}
                r={r * 0.34}
                fill={color}
              />
            );
          })}
          <circle cx={0} cy={0} r={r * 0.24} fill="#FFF7D6" />
        </>
      )}
      {kind === 'paw' && (
        <>
          <ellipse cx={0} cy={r * 0.22} rx={r * 0.46} ry={r * 0.36} fill={color} />
          <circle cx={-0.46 * r} cy={-0.26 * r} r={0.2 * r} fill={color} />
          <circle cx={-0.17 * r} cy={-0.48 * r} r={0.2 * r} fill={color} />
          <circle cx={0.17 * r} cy={-0.48 * r} r={0.2 * r} fill={color} />
          <circle cx={0.46 * r} cy={-0.26 * r} r={0.2 * r} fill={color} />
        </>
      )}
    </svg>
  );
}

function drawStampOnCanvas(
  ctx: CanvasRenderingContext2D,
  stamp: DoodleStamp,
  scaleX: number,
  scaleY: number,
): void {
  const cx = stamp.x * scaleX;
  const cy = stamp.y * scaleY;
  const r = (stamp.size * Math.min(scaleX, scaleY)) / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = stamp.color;

  if (stamp.kind === 'heart') {
    ctx.beginPath();
    ctx.moveTo(0, r * 0.72);
    ctx.bezierCurveTo(-r * 1.15, r * 0.05, -r * 0.95, -r * 0.9, 0, -r * 0.25);
    ctx.bezierCurveTo(r * 0.95, -r * 0.9, r * 1.15, r * 0.05, 0, r * 0.72);
    ctx.closePath();
    ctx.fill();
  } else if (stamp.kind === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? r * 0.95 : r * 0.42;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else if (stamp.kind === 'sparkle') {
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const ang = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? r * 0.95 : r * 0.24;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else if (stamp.kind === 'flower') {
    for (let i = 0; i < 5; i += 1) {
      const ang = (i * Math.PI * 2) / 5 - Math.PI / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * r * 0.44, Math.sin(ang) * r * 0.44, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#FFF7D6';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  } else if (stamp.kind === 'paw') {
    ctx.beginPath();
    ctx.ellipse(0, r * 0.22, r * 0.46, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    const toes: Array<[number, number, number]> = [
      [-0.46, -0.26, 0.2],
      [-0.17, -0.48, 0.2],
      [0.17, -0.48, 0.2],
      [0.46, -0.26, 0.2],
    ];
    for (const [tx, ty, tr] of toes) {
      ctx.beginPath();
      ctx.arc(tx * r, ty * r, tr * r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawStrokeOnCanvas(
  ctx: CanvasRenderingContext2D,
  stroke: DoodleStroke,
  paperHex: string,
  scaleX: number,
  scaleY: number,
  strokeScale: number,
): void {
  const pts = stroke.points;
  if (pts.length === 0) return;

  const paintColor = stroke.isEraser ? paperHex : stroke.color;
  const lineW = Math.max(1, stroke.size * strokeScale);
  ctx.strokeStyle = paintColor;
  ctx.fillStyle = paintColor;
  ctx.lineWidth = lineW;

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0][0] * scaleX, pts[0][1] * scaleY, lineW / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0][0] * scaleX, pts[0][1] * scaleY);
  for (let i = 1; i < pts.length - 1; i += 1) {
    const midX = ((pts[i][0] + pts[i + 1][0]) / 2) * scaleX;
    const midY = ((pts[i][1] + pts[i + 1][1]) / 2) * scaleY;
    ctx.quadraticCurveTo(pts[i][0] * scaleX, pts[i][1] * scaleY, midX, midY);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0] * scaleX, last[1] * scaleY);
  ctx.stroke();
}

export function drawDoodleOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  payload: DoodlePayload,
  liveStroke?: DoodleStroke | null,
): void {
  const scaleX = width / 1000;
  const scaleY = height / 1000;
  const strokeScale = Math.min(scaleX, scaleY);
  const paperHex = getPaperHex(payload.paper);

  ctx.save();
  ctx.fillStyle = paperHex;
  ctx.fillRect(0, 0, width, height);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Interleave strokes and stamps by draw order so pixel erasers cleanly erase parts of stamps too
  type DrawItem =
    | { kind: 'stroke'; order: number; stroke: DoodleStroke }
    | { kind: 'stamp'; order: number; stamp: DoodleStamp };

  const items: DrawItem[] = [];
  payload.strokes.forEach((stroke, idx) => {
    items.push({ kind: 'stroke', order: stroke.order ?? idx, stroke });
  });
  (payload.stamps ?? []).forEach((stamp, idx) => {
    items.push({ kind: 'stamp', order: stamp.order ?? 1_000_000 + idx, stamp });
  });
  items.sort((a, b) => a.order - b.order);

  for (const item of items) {
    if (item.kind === 'stroke') {
      drawStrokeOnCanvas(ctx, item.stroke, paperHex, scaleX, scaleY, strokeScale);
    } else {
      drawStampOnCanvas(ctx, item.stamp, scaleX, scaleY);
    }
  }

  if (liveStroke) {
    drawStrokeOnCanvas(ctx, liveStroke, paperHex, scaleX, scaleY, strokeScale);
  }

  ctx.restore();
}

export async function renderDoodleToPngBlob(
  payload: DoodlePayload,
  size = 1080,
): Promise<Blob> {
  const note = payload.note?.trim() ?? '';
  const extraHeight = note ? 116 : 0;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size + extraHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create image canvas.');

  drawDoodleOnCanvas(ctx, size, size, payload);

  if (note) {
    const paper = getPaperInfo(payload.paper);
    ctx.fillStyle = paper.hex;
    ctx.fillRect(0, size, size, extraHeight);

    ctx.strokeStyle = paper.isDark ? 'rgba(255,255,255,0.14)' : 'rgba(45,36,32,0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(56, size + 2);
    ctx.lineTo(size - 56, size + 2);
    ctx.stroke();

    ctx.fillStyle = paper.defaultInk;
    ctx.font = '600 34px "Caveat", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(note.slice(0, 64), size / 2, size + extraHeight / 2);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not export doodle PNG.'));
    }, 'image/png');
  });
}

interface DoodleCanvasProps {
  payload: DoodlePayload;
  interactive?: boolean;
  toolMode?: DoodleToolMode;
  brushColor?: string;
  brushSize?: number;
  activeStamp?: DoodleStampKind | null;
  onStrokeComplete?: (stroke: DoodleStroke) => void;
  onStampPlace?: (stamp: DoodleStamp) => void;
  onObjectEraseStart?: () => void;
  onObjectEraseAt?: (nx: number, ny: number) => void;
  className?: string;
}

export function DoodleCanvas({
  payload,
  interactive = false,
  toolMode = 'draw',
  brushColor = '#2D2420',
  brushSize = 8,
  activeStamp = null,
  onStrokeComplete,
  onStampPlace,
  onObjectEraseStart,
  onObjectEraseAt,
  className = '',
}: DoodleCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const livePointsRef = useRef<DoodlePoint[] | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const objectErasingRef = useRef(false);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 300, h: 300 });

  const isPixelErase = toolMode === 'pixel_erase';
  const isObjectErase = toolMode === 'object_erase';
  const isStampMode = toolMode === 'stamp' && Boolean(activeStamp);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { w, h } = sizeRef.current;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const targetW = Math.max(1, Math.round(w * dpr));
    const targetH = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const liveStroke = livePointsRef.current
      ? {
          color: brushColor,
          size: brushSize,
          points: livePointsRef.current,
          isEraser: isPixelErase,
        }
      : null;
    drawDoodleOnCanvas(ctx, w, h, payload, liveStroke);
  }, [payload, brushColor, brushSize, isPixelErase]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const updateSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        sizeRef.current = { w: rect.width, h: rect.height };
        redraw();
      }
    };

    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateSize);
      ro.observe(canvas);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [redraw]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  const toNormalized = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 1000;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 1000;
    return [nx, ny];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive || activePointerIdRef.current !== null) return;
    e.preventDefault();
    e.stopPropagation();

    const [nx, ny] = toNormalized(e);

    if (isObjectErase && onObjectEraseAt) {
      activePointerIdRef.current = e.pointerId;
      objectErasingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      onObjectEraseStart?.();
      onObjectEraseAt(nx, ny);
      return;
    }

    if (isStampMode && activeStamp && onStampPlace) {
      onStampPlace({
        kind: activeStamp,
        x: Math.max(0, Math.min(1000, Math.round(nx))),
        y: Math.max(0, Math.min(1000, Math.round(ny))),
        color: brushColor,
        size: 72,
      });
      return;
    }

    activePointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);

    const used = countPayloadPoints(payload.strokes);
    livePointsRef.current = appendStrokePoint([], nx, ny, used);
    redraw();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive || activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();

    if (objectErasingRef.current && onObjectEraseAt) {
      const [nx, ny] = toNormalized(e);
      onObjectEraseAt(nx, ny);
      return;
    }

    if (!livePointsRef.current) return;
    const used = countPayloadPoints(payload.strokes) + livePointsRef.current.length;
    const [nx, ny] = toNormalized(e);
    const nextPts = appendStrokePoint(livePointsRef.current, nx, ny, used);
    if (nextPts !== livePointsRef.current) {
      livePointsRef.current = nextPts;
      redraw();
    }
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive || activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    activePointerIdRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (objectErasingRef.current) {
      objectErasingRef.current = false;
      return;
    }

    const pts = livePointsRef.current;
    livePointsRef.current = null;
    if (pts && pts.length > 0 && onStrokeComplete) {
      onStrokeComplete({
        color: brushColor,
        size: brushSize,
        points: pts,
        ...(isPixelErase ? { isEraser: true } : {}),
      });
    } else {
      redraw();
    }
  };

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={interactive ? { touchAction: 'none', display: 'block' } : { display: 'block' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishStroke}
      onPointerCancel={finishStroke}
    />
  );
}
