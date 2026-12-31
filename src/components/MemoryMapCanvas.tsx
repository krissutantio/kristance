import { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import {
  MAP_REGIONS,
  MAP_VIEW_HEIGHT,
  MAP_VIEW_WIDTH,
  buildHomeArcPath,
  projectLatLon,
  type MemoryPinPayload,
} from '../lib/memoryMap';
import type { MemoryPinRow } from '../lib/supabase';

export interface DecryptedPinItem {
  row: MemoryPinRow;
  payload: MemoryPinPayload;
}

interface HomePoint {
  name: string;
  lat: number;
  lon: number;
}

interface MemoryMapCanvasProps {
  pins: DecryptedPinItem[];
  selectedPinId: string | null;
  onSelectPin: (id: string) => void;
  myHome?: HomePoint | null;
  partnerHome?: HomePoint | null;
  focusTarget?: { lat: number; lon: number; key: number } | null;
}

// Continent outlines as [lat, lon] tuples projected through projectLatLon()
// so every real-world city lands with accurate geographic alignment.
const CONTINENT_POLYGONS: Array<[number, number][]> = [
  // North & Central America
  [
    [70, -162], [71, -156], [69, -138], [68, -125], [68, -110], [64, -95],
    [59, -95], [55, -80], [61, -78], [62, -74], [58, -64], [53, -55],
    [47, -53], [45, -63], [41, -70], [40.5, -74], [38, -75], [35, -76],
    [31, -81], [25, -80], [25, -82], [29, -85], [30, -90], [29, -95],
    [25, -97], [21, -97], [21, -87], [17, -88], [15, -83], [9, -78],
    [8, -82], [14, -92], [19, -104], [24, -110], [32, -117], [37.7, -122.4],
    [42, -124.5], [48.5, -124.7], [55, -131], [60, -141], [60, -152], [55, -163],
    [60, -166], [66, -168],
  ],
  // Greenland
  [
    [78, -68], [81, -45], [81, -20], [72, -22], [65, -39], [60, -44],
    [64, -52], [72, -56], [76, -68],
  ],
  // South America
  [
    [11, -75], [11, -63], [5, -51], [0, -50], [-5, -35], [-13, -38],
    [-23, -43], [-34, -53], [-42, -64], [-55, -68], [-53, -74], [-42, -74],
    [-33, -71.5], [-18, -71], [-5, -81], [4, -77],
  ],
  // UK & Ireland
  [
    [58.5, -5], [57.5, -1.8], [52.5, 1.7], [50, -5.5], [53, -4.5], [55, -6],
  ],
  [
    [55, -7.5], [53.5, -6.2], [51.5, -9.5], [54, -10],
  ],
  // Europe (West & Central) + Scandinavia
  [
    [36, -9.2], [37, -5], [41, 2], [43, 3.5], [43, 7], [44, 9],
    [40.5, 18], [45.5, 13.5], [41, 19.5], [37.5, 22], [40.5, 26], [46, 30],
    [55, 29], [60, 30], [65, 25], [69, 28], [71, 25], [68, 15],
    [62, 5.5], [59, 6], [56, 8.5], [54, 10], [58, 11], [63, 19],
    [59, 18], [55.5, 13], [54, 8], [52, 4.5], [48.5, -4.5], [43.5, -1.5],
    [43, -9],
  ],
  // Africa
  [
    [35.5, -6], [37, 10], [32, 15], [31, 32], [22, 37], [12, 44],
    [11, 51], [2, 45], [-6, 39], [-16, 40], [-26, 33], [-34.5, 20],
    [-34, 18], [-22, 14], [-10, 13], [4, 9], [5, -4], [6, -11],
    [15, -17], [28, -13],
  ],
  // Madagascar
  [
    [-12.5, 49.5], [-16, 50], [-25, 47], [-25, 44], [-16, 45],
  ],
  // Asia / Eurasia (from Urals/Middle East to Siberia, India, SE Asia)
  [
    [46, 30], [42, 41], [37, 36], [30, 32], [22, 39], [13, 44],
    [22, 59], [25, 56], [26, 50], [29, 48], [25, 62], [22, 69],
    [8, 77], [14, 80], [22, 88], [16, 97], [8, 99], [1.3, 103.8],
    [11, 104.5], [12, 109], [21, 107], [22.5, 114], [25, 119], [31, 121.5],
    [36, 120], [39, 118], [40, 124], [35.5, 129], [39, 128], [43, 132],
    [51, 140], [58, 140], [60, 160], [65, 178], [70, 170], [72, 130],
    [74, 105], [71, 70], [68, 52], [69, 32], [60, 30], [55, 29],
  ],
  // Japan
  [
    [44, 145], [41, 141], [35.6, 139.8], [33.5, 130], [35, 132], [40, 140],
  ],
  // Philippines
  [
    [18.5, 121], [14, 123], [7, 126], [7, 122], [14, 120],
  ],
  // Indonesia (Sumatra/Java/Borneo/Sulawesi simplified)
  [
    [5.5, 95.5], [-6, 105.5], [-8.5, 116], [-6.5, 107], [1, 100],
  ],
  [
    [5, 116], [1, 118.5], [-3.5, 116], [-3, 111], [2, 109],
  ],
  // Australia
  [
    [-12, 131], [-12, 136], [-15, 136], [-11, 142], [-19, 147], [-28, 153.5],
    [-37.5, 150], [-38, 141], [-32, 133], [-34.5, 115], [-21, 114], [-15, 124],
  ],
  // New Zealand
  [
    [-35, 173], [-38, 178], [-46, 167], [-41, 172],
  ],
];

const LAND_PATHS = CONTINENT_POLYGONS.map((poly) =>
  poly
    .map(([lat, lon], idx) => {
      const { x, y } = projectLatLon(lat, lon);
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ') + ' Z',
);

const LAT_GRID = [-30, 0, 30, 60].map((lat) => projectLatLon(lat, 0).y);
const LON_GRID = [-120, -60, 0, 60, 120].map((lon) => projectLatLon(0, lon).x);

function clampView(cx: number, cy: number, zoom: number): { cx: number; cy: number; zoom: number } {
  const safeZoom = Math.max(1, Math.min(5, zoom));
  const halfW = MAP_VIEW_WIDTH / (2 * safeZoom);
  const halfH = MAP_VIEW_HEIGHT / (2 * safeZoom);
  return {
    cx: Math.max(halfW, Math.min(MAP_VIEW_WIDTH - halfW, cx)),
    cy: Math.max(halfH, Math.min(MAP_VIEW_HEIGHT - halfH, cy)),
    zoom: safeZoom,
  };
}

export function MemoryMapCanvas({
  pins,
  selectedPinId,
  onSelectPin,
  myHome,
  partnerHome,
  focusTarget,
}: MemoryMapCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startCx: number;
    startCy: number;
    moved: boolean;
  } | null>(null);
  const wasDragRef = useRef(false);

  const [view, setView] = useState<{ cx: number; cy: number; zoom: number }>({
    cx: 500,
    cy: 250,
    zoom: 1,
  });
  const [activeRegion, setActiveRegion] = useState<'world' | 'us' | 'europe' | 'asia' | null>('world');

  // Focus smoothly onto a specific pin when tapped from the list or map
  useEffect(() => {
    if (!focusTarget) return;
    const pt = projectLatLon(focusTarget.lat, focusTarget.lon);
    setView((curr) => clampView(pt.x, pt.y, Math.max(curr.zoom, 3.0)));
    setActiveRegion(null);
  }, [focusTarget]);

  const isWorldView = view.zoom <= 1.001;
  const vbW = isWorldView ? MAP_VIEW_WIDTH + 46 : MAP_VIEW_WIDTH / view.zoom;
  const vbH = isWorldView ? MAP_VIEW_HEIGHT : MAP_VIEW_HEIGHT / view.zoom;
  const vbX = isWorldView ? -10 : view.cx - vbW / 2;
  const vbY = isWorldView ? 0 : view.cy - vbH / 2;
  const pinScale = 1 / Math.sqrt(view.zoom);

  const homePoints = useMemo(() => {
    const mine = myHome ? { ...myHome, ...projectLatLon(myHome.lat, myHome.lon) } : null;
    const theirs = partnerHome
      ? { ...partnerHome, ...projectLatLon(partnerHome.lat, partnerHome.lon) }
      : null;
    const arc = mine && theirs ? buildHomeArcPath(mine, theirs) : null;
    return { mine, theirs, arc };
  }, [myHome, partnerHome]);

  const handleSelectRegion = (region: (typeof MAP_REGIONS)[number]) => {
    setActiveRegion(region.id);
    setView(clampView(region.cx, region.cy, region.zoom));
  };

  const handleZoom = (factor: number) => {
    setActiveRegion(null);
    setView((curr) => clampView(curr.cx, curr.cy, curr.zoom * factor));
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    wasDragRef.current = false;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startCx: view.cx,
      startCy: view.cy,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    const svg = svgRef.current;
    if (!drag || !svg || drag.pointerId !== e.pointerId) return;

    const dxPx = e.clientX - drag.startX;
    const dyPx = e.clientY - drag.startY;
    if (Math.abs(dxPx) > 4 || Math.abs(dyPx) > 4) {
      drag.moved = true;
      wasDragRef.current = true;
    }

    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dxUnits = (dxPx / rect.width) * vbW;
    const dyUnits = (dyPx / rect.height) * vbH;
    setActiveRegion(null);
    setView(clampView(drag.startCx - dxUnits, drag.startCy - dyUnits, view.zoom));
  };

  const handlePointerEnd = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current || dragRef.current.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
  };

  return (
    <div className="map-2d-wrap">
      <div className="map-stage">
        <svg
          ref={svgRef}
          className="map-svg"
          viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Private world memory map"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
        >
          {/* Subtle gridlines */}
          {LAT_GRID.map((y) => (
            <line
              key={`lat-${y}`}
              x1="-60"
              y1={y}
              x2={MAP_VIEW_WIDTH + 60}
              y2={y}
              className="map-gridline"
            />
          ))}
          {LON_GRID.map((x) => (
            <line
              key={`lon-${x}`}
              x1={x}
              y1="-60"
              x2={x}
              y2={MAP_VIEW_HEIGHT + 60}
              className="map-gridline"
            />
          ))}

        {/* Stylized landmass polygons */}
        {LAND_PATHS.map((d, idx) => (
          <path key={idx} d={d} className="map-land" />
        ))}

        {/* Dashed flight arc connecting both home cities (non-clickable) */}
        {homePoints.arc && (
          <path
            d={homePoints.arc}
            className="map-home-arc"
            strokeWidth={2 * pinScale}
            strokeDasharray={`${5 * pinScale} ${4 * pinScale}`}
          />
        )}

        {/* Home city markers (distinct sky-blue, strictly non-clickable) */}
        {[homePoints.mine, homePoints.theirs].map(
          (home, idx) =>
            home && (
              <g key={`home-${idx}`} style={{ pointerEvents: 'none' }} aria-hidden="true">
                <circle
                  cx={home.x}
                  cy={home.y}
                  r={10.5 * pinScale}
                  className="map-home-halo"
                />
                <circle
                  cx={home.x}
                  cy={home.y}
                  r={5.8 * pinScale}
                  className="map-home-dot"
                  strokeWidth={2 * pinScale}
                />
              </g>
            ),
        )}

        {/* Memory & dream pins (non-selected first so selected always sits on top) */}
        {[...pins]
          .sort((a, b) => Number(a.row.id === selectedPinId) - Number(b.row.id === selectedPinId))
          .map(({ row, payload }) => {
            const pt = projectLatLon(payload.lat, payload.lon);
            const isSelected = row.id === selectedPinId;
            const isVisited = row.kind === 'visited';
            const radius = (isSelected ? 11 : 8.4) * pinScale;

            return (
              <g
                key={row.id}
                className="map-pin-group"
                role="button"
                tabIndex={0}
                aria-label={`${payload.placeName} (${isVisited ? 'Visited' : 'Dream spot'})`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (wasDragRef.current) {
                    wasDragRef.current = false;
                    return;
                  }
                  onSelectPin(row.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectPin(row.id);
                  }
                }}
              >
                {/* Invisible generous thumb hit zone */}
                <circle cx={pt.x} cy={pt.y} r={16 * pinScale} fill="transparent" />

                {isSelected && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={17 * pinScale}
                    className={isVisited ? 'map-pin-halo-visited' : 'map-pin-halo-dream'}
                  />
                )}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={radius}
                  className={isVisited ? 'map-pin-visited' : 'map-pin-dream'}
                  strokeWidth={2 * pinScale}
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={2.5 * pinScale}
                  className={isVisited ? 'map-pin-dot-visited' : 'map-pin-dot-dream'}
                />
              </g>
            );
          })}
      </svg>

      <div className="map-zoom-controls">
        <button
          type="button"
          className="map-zoom-btn"
          aria-label="Zoom in"
          onClick={() => handleZoom(1.45)}
        >
          <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="map-zoom-btn"
          aria-label="Zoom out"
          onClick={() => handleZoom(1 / 1.45)}
        >
          <Minus size={16} strokeWidth={2.4} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="map-zoom-btn"
          aria-label="Reset map view"
          onClick={() => handleSelectRegion(MAP_REGIONS[0])}
        >
          <RotateCcw size={14} strokeWidth={2.3} aria-hidden="true" />
        </button>
      </div>

      <div className="map-legend">
        {(homePoints.mine || homePoints.theirs) && (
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

      <div className="map-region-strip" role="group" aria-label="Map region shortcuts">
        {MAP_REGIONS.map((region) => (
          <button
            key={region.id}
            type="button"
            className={`map-region-strip-btn ${activeRegion === region.id ? 'active' : ''}`}
            onClick={() => handleSelectRegion(region)}
          >
            {region.label}
          </button>
        ))}
      </div>
    </div>
  );
}
