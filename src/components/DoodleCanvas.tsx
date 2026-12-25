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

  ctx.save();
  ctx.fillStyle = getPaperHex(payload.paper);
  ctx.fillRect(0, 0, width, height);

  const strokes = liveStroke ? [...payload.strokes, liveStroke] : payload.strokes;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const stroke of strokes) {
    const pts = stroke.points;
    if (pts.length === 0) continue;

    const lineW = Math.max(1, stroke.size * strokeScale);
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineWidth = lineW;

    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0][0] * scaleX, pts[0][1] * scaleY, lineW / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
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

  for (const stamp of payload.stamps ?? []) {
    drawStampOnCanvas(ctx, stamp, scaleX, scaleY);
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
    ctx.font = '600 34px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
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
  brushColor?: string;
  brushSize?: number;
  activeStamp?: DoodleStampKind | null;
  onStrokeComplete?: (stroke: DoodleStroke) => void;
  onStampPlace?: (stamp: DoodleStamp) => void;
  className?: string;
}

export function DoodleCanvas({
  payload,
  interactive = false,
  brushColor = '#2D2420',
  brushSize = 8,
  activeStamp = null,
  onStrokeComplete,
  onStampPlace,
  className = '',
}: DoodleCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const livePointsRef = useRef<DoodlePoint[] | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 300, h: 300 });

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
      ? { color: brushColor, size: brushSize, points: livePointsRef.current }
      : null;
    drawDoodleOnCanvas(ctx, w, h, payload, liveStroke);
  }, [payload, brushColor, brushSize]);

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

    if (activeStamp && onStampPlace) {
      const [nx, ny] = toNormalized(e);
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
    const [nx, ny] = toNormalized(e);
    livePointsRef.current = appendStrokePoint([], nx, ny, used);
    redraw();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive || activePointerIdRef.current !== e.pointerId || !livePointsRef.current) {
      return;
    }
    e.preventDefault();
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

    const pts = livePointsRef.current;
    livePointsRef.current = null;
    if (pts && pts.length > 0 && onStrokeComplete) {
      onStrokeComplete({
        color: brushColor,
        size: brushSize,
        points: pts,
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
