export type CameraZoomMode = 'hardware' | 'digital';

export interface CameraZoomCapability {
  min?: number;
  max?: number;
  step?: number;
}

export interface CameraZoomBounds {
  mode: CameraZoomMode;
  min: number;
  max: number;
  step: number;
  initial: number;
}

export interface DigitalCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export const MAX_HARDWARE_ZOOM = 5;
export const MAX_DIGITAL_ZOOM = 3;
export const DIGITAL_ZOOM_STEP = 0.1;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function clampZoom(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return round2(min);
  return round2(Math.min(max, Math.max(min, value)));
}

export function snapZoomToStep(
  value: number,
  min: number,
  max: number,
  step: number,
): number {
  const clamped = Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
  if (!Number.isFinite(step) || step <= 0) return round2(clamped);
  const snapped = Math.round((clamped - min) / step) * step + min;
  return clampZoom(snapped, min, max);
}

export function resolveCameraZoomBounds(
  capabilitiesZoom?: CameraZoomCapability | null,
  currentSettingZoom?: number | null,
): CameraZoomBounds {
  const rawMin = capabilitiesZoom?.min;
  const rawMax = capabilitiesZoom?.max;

  if (
    typeof rawMin === 'number' &&
    typeof rawMax === 'number' &&
    Number.isFinite(rawMin) &&
    Number.isFinite(rawMax) &&
    rawMax > rawMin + 0.05
  ) {
    const min = Math.max(0.5, round2(rawMin));
    const max = Math.max(min, round2(Math.min(rawMax, MAX_HARDWARE_ZOOM)));
    const rawStep = capabilitiesZoom?.step;
    const step =
      typeof rawStep === 'number' && Number.isFinite(rawStep) && rawStep > 0
        ? Math.min(rawStep, 0.25)
        : 0.1;
    const defaultInitial = min <= 1 && max >= 1 ? 1 : min;
    const initial =
      typeof currentSettingZoom === 'number' && Number.isFinite(currentSettingZoom)
        ? clampZoom(currentSettingZoom, min, max)
        : defaultInitial;

    return {
      mode: 'hardware',
      min,
      max,
      step,
      initial,
    };
  }

  return {
    mode: 'digital',
    min: 1,
    max: MAX_DIGITAL_ZOOM,
    step: DIGITAL_ZOOM_STEP,
    initial: 1,
  };
}

export function computePinchZoom(
  startZoom: number,
  startDist: number,
  currentDist: number,
  min: number,
  max: number,
): number {
  if (
    !Number.isFinite(startDist) ||
    startDist <= 0 ||
    !Number.isFinite(currentDist) ||
    currentDist <= 0
  ) {
    return clampZoom(startZoom, min, max);
  }
  return clampZoom(startZoom * (currentDist / startDist), min, max);
}

export function buildZoomPresets(min: number, max: number): number[] {
  const presets: number[] = [];
  if (min <= 0.6) presets.push(0.5);
  if (min <= 1.05 && max >= 1) presets.push(1);
  if (max >= 1.95) presets.push(2);
  if (max >= 2.95) presets.push(3);

  if (presets.length < 2 && max > min + 0.1) {
    return [round1(min), round1(max)];
  }
  return presets;
}

export function getActivePresetIndex(zoom: number, presets: number[]): number {
  if (presets.length === 0) return 0;
  let active = 0;
  for (let i = 0; i < presets.length; i++) {
    if (zoom + 0.04 >= presets[i]) {
      active = i;
    }
  }
  return active;
}

export function formatZoomLabel(zoom: number, showUnit = true): string {
  const rounded = round1(Number.isFinite(zoom) ? zoom : 1);
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return showUnit ? `${text}×` : text;
}

export function computeDigitalCropRect(
  videoWidth: number,
  videoHeight: number,
  zoom: number,
): DigitalCropRect {
  const safeZ = Math.max(1, Number.isFinite(zoom) ? zoom : 1);
  const sw = videoWidth / safeZ;
  const sh = videoHeight / safeZ;
  const sx = (videoWidth - sw) / 2;
  const sy = (videoHeight - sh) / 2;
  return { sx, sy, sw, sh };
}
