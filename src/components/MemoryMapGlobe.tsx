import { useEffect, useMemo, useRef, useState } from 'react';
import createGlobe, { type Arc, type Globe, type Marker } from 'cobe';
import { RotateCcw } from 'lucide-react';
import { playCozyPop } from '../lib/cozyAudio';
import {
  THEME_CHANGE_EVENT,
  getSavedTheme,
  getThemeMeta,
  type AppThemeId,
} from '../lib/theme';
import type { DecryptedPinItem } from './MemoryMapCanvas';

interface HomePoint {
  name: string;
  lat: number;
  lon: number;
}

const MARKER_ELEVATION = 0.025;

interface MemoryMapGlobeProps {
  pins: DecryptedPinItem[];
  selectedPinId: string | null;
  onSelectPin: (id: string) => void;
  myHome?: HomePoint | null;
  partnerHome?: HomePoint | null;
  focusTarget?: { lat: number; lon: number; key: number } | null;
  onSwitchTo2d: () => void;
}

function latLonToPhiTheta(lat: number, lon: number): { phi: number; theta: number } {
  const clampedLat = Math.max(-75, Math.min(75, lat));
  const phi = ((270 - lon) * Math.PI) / 180;
  const theta = (clampedLat * Math.PI) / 180;
  return { phi, theta };
}

function projectGlobePin(
  lat: number,
  lon: number,
  phi: number,
  theta: number,
  canvasAspect: number,
  rectWidth: number,
  rectHeight: number,
): { x: number; y: number; visible: boolean; depthZ: number } {
  const latRad = (lat * Math.PI) / 180;
  const lonRad = (lon * Math.PI) / 180 - Math.PI;
  const cosLat = Math.cos(latRad);
  const rad = 0.8 + MARKER_ELEVATION;
  const x0 = -cosLat * Math.cos(lonRad) * rad;
  const y0 = Math.sin(latRad) * rad;
  const z0 = cosLat * Math.sin(lonRad) * rad;

  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const rx = cosPhi * x0 + sinPhi * z0;
  const ry = y0;
  const rz = cosPhi * z0 - sinPhi * x0;

  const cosTheta = Math.cos(theta);
  const sinTheta = Math.sin(theta);
  const screenX = rx;
  const screenY = cosTheta * ry - sinTheta * rz;
  const depthZ = sinTheta * ry + cosTheta * rz;

  const visible = depthZ >= 0 || Math.hypot(screenX, screenY) >= 0.8;
  const x = ((screenX / canvasAspect + 1) / 2) * rectWidth;
  const y = ((-screenY + 1) / 2) * rectHeight;
  return { x, y, visible, depthZ };
}

function normalizeAngleDiff(current: number, target: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function readIsDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function readReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function MemoryMapGlobe({
  pins,
  selectedPinId,
  onSelectPin,
  myHome,
  partnerHome,
  focusTarget,
  onSwitchTo2d,
}: MemoryMapGlobeProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const globeRef = useRef<Globe | null>(null);
  const rafRef = useRef<number | null>(null);

  const phiRef = useRef(0.3);
  const thetaRef = useRef(0.28);
  const targetPhiRef = useRef<number | null>(null);
  const targetThetaRef = useRef<number | null>(null);
  const velPhiRef = useRef(0);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);
  const autoSpinRef = useRef(true);

  const [themeId, setThemeId] = useState<AppThemeId>(() => getSavedTheme());
  const [isDark, setIsDark] = useState<boolean>(() => readIsDark());
  const [webglFailed, setWebglFailed] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [hoveringPin, setHoveringPin] = useState(false);

  // React instantly to theme picker changes & OS light/dark changes
  useEffect(() => {
    const onThemeChange = (e: Event) => {
      const next = (e as CustomEvent<AppThemeId>).detail;
      if (next) setThemeId(next);
    };
    window.addEventListener(THEME_CHANGE_EVENT, onThemeChange);

    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onMqChange = (e: MediaQueryListEvent) => setIsDark(e.matches);
    mq?.addEventListener?.('change', onMqChange);

    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, onThemeChange);
      mq?.removeEventListener?.('change', onMqChange);
    };
  }, []);

  const palette = useMemo(() => {
    const meta = getThemeMeta(themeId);
    return isDark ? meta.globe.dark : meta.globe.light;
  }, [themeId, isDark]);

  const markers = useMemo<Marker[]>(() => {
    const list: Marker[] = [];
    if (myHome) {
      list.push({
        location: [myHome.lat, myHome.lon],
        size: 0.085,
        color: palette.homeMarker,
        id: 'home-me',
      });
    }
    if (partnerHome) {
      list.push({
        location: [partnerHome.lat, partnerHome.lon],
        size: 0.085,
        color: palette.homeMarker,
        id: 'home-partner',
      });
    }
    for (const { row, payload } of pins) {
      const isSelected = row.id === selectedPinId;
      const isVisited = row.kind === 'visited';
      list.push({
        location: [payload.lat, payload.lon],
        size: isSelected ? 0.115 : 0.068,
        color: isVisited ? palette.visitedMarker : palette.dreamMarker,
        id: row.id,
      });
    }
    return list;
  }, [myHome, partnerHome, pins, selectedPinId, palette]);

  const arcs = useMemo<Arc[]>(() => {
    if (!myHome || !partnerHome) return [];
    return [
      {
        from: [myHome.lat, myHome.lon],
        to: [partnerHome.lat, partnerHome.lon],
        color: palette.homeMarker,
        id: 'us-arc',
      },
    ];
  }, [myHome, partnerHome, palette.homeMarker]);

  // Initial orientation centered toward home cities (or first pin)
  useEffect(() => {
    if (hasInteracted) return;
    const anchor = myHome && partnerHome
      ? { lat: (myHome.lat + partnerHome.lat) / 2, lon: (myHome.lon + partnerHome.lon) / 2 }
      : myHome || partnerHome || (pins[0] ? { lat: pins[0].payload.lat, lon: pins[0].payload.lon } : null);
    if (anchor) {
      const next = latLonToPhiTheta(anchor.lat, anchor.lon);
      phiRef.current = next.phi;
      thetaRef.current = Math.max(-0.5, Math.min(0.75, next.theta));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rotate smoothly to any selected pin
  useEffect(() => {
    if (!focusTarget) return;
    const next = latLonToPhiTheta(focusTarget.lat, focusTarget.lon);
    targetPhiRef.current = next.phi;
    targetThetaRef.current = Math.max(-0.85, Math.min(0.95, next.theta));
    autoSpinRef.current = false;
    velPhiRef.current = 0;
  }, [focusTarget]);

  // Create WebGL globe once
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(240, wrap.clientWidth || 320);
    const height = Math.max(200, wrap.clientHeight || Math.round(width / 1.32));

    let globe: Globe | null = null;
    try {
      globe = createGlobe(canvas, {
        devicePixelRatio: dpr,
        width: width * dpr,
        height: height * dpr,
        phi: phiRef.current,
        theta: thetaRef.current,
        dark: palette.dark,
        diffuse: palette.diffuse,
        mapSamples: 14000,
        mapBrightness: palette.mapBrightness,
        baseColor: palette.baseColor,
        markerColor: palette.visitedMarker,
        glowColor: palette.glowColor,
        arcColor: palette.homeMarker,
        arcWidth: 0.7,
        arcHeight: 0.24,
        markerElevation: MARKER_ELEVATION,
        opacity: palette.opacity,
        markers,
        arcs,
      });
      globeRef.current = globe;
      setWebglFailed(false);
    } catch {
      setWebglFailed(true);
      return;
    }

    const reducedMotion = readReducedMotion();

    const loop = () => {
      if (!dragRef.current) {
        if (targetPhiRef.current !== null && targetThetaRef.current !== null) {
          const dPhi = normalizeAngleDiff(phiRef.current, targetPhiRef.current);
          const dTheta = targetThetaRef.current - thetaRef.current;
          phiRef.current += dPhi * 0.095;
          thetaRef.current += dTheta * 0.095;
          if (Math.abs(dPhi) < 0.004 && Math.abs(dTheta) < 0.004) {
            phiRef.current = targetPhiRef.current;
            thetaRef.current = targetThetaRef.current;
            targetPhiRef.current = null;
            targetThetaRef.current = null;
          }
        } else if (Math.abs(velPhiRef.current) > 0.0004) {
          phiRef.current += velPhiRef.current;
          velPhiRef.current *= 0.94;
        } else if (autoSpinRef.current && !reducedMotion) {
          phiRef.current += 0.0028;
        }
      }

      globeRef.current?.update({
        phi: phiRef.current,
        theta: thetaRef.current,
      });

      rafRef.current = window.requestAnimationFrame(loop);
    };

    rafRef.current = window.requestAnimationFrame(loop);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      globe?.destroy();
      globeRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push live theme, markers & arc updates without recreating the WebGL context
  useEffect(() => {
    globeRef.current?.update({
      dark: palette.dark,
      diffuse: palette.diffuse,
      mapBrightness: palette.mapBrightness,
      baseColor: palette.baseColor,
      glowColor: palette.glowColor,
      markerColor: palette.visitedMarker,
      arcColor: palette.homeMarker,
      opacity: palette.opacity,
      markers,
      arcs,
    });
  }, [palette, markers, arcs]);

  const findHitPin = (
    clientX: number,
    clientY: number,
    hitRadiusPx: number,
  ): DecryptedPinItem | null => {
    const canvas = canvasRef.current;
    if (!canvas || pins.length === 0) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const canvasAspect =
      canvas.height > 0 ? canvas.width / canvas.height : rect.width / rect.height;
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;

    let best: { item: DecryptedPinItem; dist: number; depthZ: number } | null = null;
    for (const item of pins) {
      const proj = projectGlobePin(
        item.payload.lat,
        item.payload.lon,
        phiRef.current,
        thetaRef.current,
        canvasAspect,
        rect.width,
        rect.height,
      );
      if (!proj.visible || proj.depthZ < -0.05) continue;
      const dist = Math.hypot(localX - proj.x, localY - proj.y);
      if (dist > hitRadiusPx) continue;
      if (
        !best ||
        dist < best.dist - 0.5 ||
        (Math.abs(dist - best.dist) <= 0.5 && proj.depthZ > best.depthZ)
      ) {
        best = { item, dist, depthZ: proj.depthZ };
      }
    }
    return best?.item ?? null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    setHasInteracted(true);
    autoSpinRef.current = false;
    targetPhiRef.current = null;
    targetThetaRef.current = null;
    velPhiRef.current = 0;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) {
      if (e.pointerType !== 'touch') {
        const hit = Boolean(findHitPin(e.clientX, e.clientY, 22));
        setHoveringPin((prev) => (prev === hit ? prev : hit));
      }
      return;
    }
    if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 8) {
      drag.moved = true;
    }
    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    const deltaPhi = dx * 0.0085;
    phiRef.current += deltaPhi;
    velPhiRef.current = deltaPhi;
    thetaRef.current = Math.max(-0.95, Math.min(1.05, thetaRef.current + dy * 0.0065));
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLCanvasElement>, isCancel: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;

    if (!isCancel && !drag.moved) {
      const hit = findHitPin(e.clientX, e.clientY, 36);
      if (hit) {
        playCozyPop();
        autoSpinRef.current = false;
        velPhiRef.current = 0;
        const next = latLonToPhiTheta(hit.payload.lat, hit.payload.lon);
        targetPhiRef.current = next.phi;
        targetThetaRef.current = Math.max(-0.85, Math.min(0.95, next.theta));
        onSelectPin(hit.row.id);
      }
    }
  };

  const handleReset = () => {
    velPhiRef.current = 0;
    targetPhiRef.current = null;
    targetThetaRef.current = null;
    autoSpinRef.current = true;
    const anchor = myHome && partnerHome
      ? { lat: (myHome.lat + partnerHome.lat) / 2, lon: (myHome.lon + partnerHome.lon) / 2 }
      : myHome || partnerHome;
    if (anchor) {
      const next = latLonToPhiTheta(anchor.lat, anchor.lon);
      targetPhiRef.current = next.phi;
      targetThetaRef.current = Math.max(-0.5, Math.min(0.75, next.theta));
    }
  };

  if (webglFailed) {
    return (
      <div className="globe-fallback">
        <p className="helper-text">3D globe is unavailable on this browser.</p>
        <button type="button" className="map-action-pill" onClick={onSwitchTo2d}>
          Switch to 2D Map
        </button>
      </div>
    );
  }

  return (
    <div ref={wrapRef} className="globe-stage">
      <canvas
        ref={canvasRef}
        className={`globe-canvas ${hoveringPin ? 'is-pin-hover' : ''}`}
        aria-label="Interactive 3D memory globe — drag to spin, tap a pin for details"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => handlePointerEnd(e, false)}
        onPointerCancel={(e) => handlePointerEnd(e, true)}
        onPointerLeave={() => setHoveringPin(false)}
      />

      {!hasInteracted && (
        <div className="globe-hint-chip" aria-hidden="true">
          {pins.length > 0 ? 'Drag to spin · Tap a pin' : 'Drag to spin'}
        </div>
      )}

      <div className="map-zoom-controls">
        <button
          type="button"
          className="map-zoom-btn"
          aria-label="Reset globe spin"
          onClick={handleReset}
        >
          <RotateCcw size={14} strokeWidth={2.3} aria-hidden="true" />
        </button>
      </div>

      <div className="map-legend">
        {(myHome || partnerHome) && (
          <span className="map-legend-item">
            <span className="map-legend-dot home" /> Us
          </span>
        )}
        <span className="map-legend-item">
          <span className="map-legend-dot visited" /> Visited
        </span>
        <span className="map-legend-item">
          <span className="map-legend-dot dream" /> Dream
        </span>
      </div>
    </div>
  );
}
