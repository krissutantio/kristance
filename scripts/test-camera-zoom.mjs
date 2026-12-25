import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildZoomPresets,
  clampZoom,
  computeDigitalCropRect,
  computePinchZoom,
  formatZoomLabel,
  getActivePresetIndex,
  resolveCameraZoomBounds,
  snapZoomToStep,
} from '../src/lib/cameraZoom.ts';

test('resolveCameraZoomBounds uses capped hardware range when supported and falls back to digital', () => {
  const hw = resolveCameraZoomBounds({ min: 0.5, max: 10, step: 0.1 }, 1);
  assert.deepEqual(hw, { mode: 'hardware', min: 0.5, max: 5, step: 0.1, initial: 1 });

  const hwMissingSetting = resolveCameraZoomBounds({ min: 1, max: 4, step: 0.5 }, null);
  assert.deepEqual(hwMissingSetting, { mode: 'hardware', min: 1, max: 4, step: 0.25, initial: 1 });

  const digital = resolveCameraZoomBounds(null, null);
  assert.deepEqual(digital, { mode: 'digital', min: 1, max: 3, step: 0.1, initial: 1 });
});

test('computePinchZoom scales proportionally, clamps bounds, and guards invalid distances', () => {
  assert.equal(computePinchZoom(1, 100, 200, 1, 3), 2);
  assert.equal(computePinchZoom(2, 200, 100, 0.5, 5), 1);
  assert.equal(computePinchZoom(2, 100, 300, 1, 3), 3);
  assert.equal(computePinchZoom(1, 200, 50, 0.5, 5), 0.5);
  assert.equal(computePinchZoom(1.5, 0, 120, 1, 3), 1.5);
  assert.equal(computePinchZoom(1.5, 100, 0, 1, 3), 1.5);
  assert.equal(clampZoom(Number.NaN, 1, 3), 1);
  assert.equal(snapZoomToStep(1.37, 1, 3, 0.1), 1.4);
});

test('buildZoomPresets, getActivePresetIndex, and formatZoomLabel match iPhone Camera behavior', () => {
  assert.deepEqual(buildZoomPresets(0.5, 5), [0.5, 1, 2, 3]);
  assert.deepEqual(buildZoomPresets(1, 3), [1, 2, 3]);
  assert.deepEqual(buildZoomPresets(1, 1.8), [1, 1.8]);

  const presets = [0.5, 1, 2, 3];
  assert.equal(getActivePresetIndex(0.5, presets), 0);
  assert.equal(getActivePresetIndex(1, presets), 1);
  assert.equal(getActivePresetIndex(1.4, presets), 1);
  assert.equal(getActivePresetIndex(1.99, presets), 2);
  assert.equal(getActivePresetIndex(3, presets), 3);

  assert.equal(formatZoomLabel(1), '1×');
  assert.equal(formatZoomLabel(2, false), '2');
  assert.equal(formatZoomLabel(0.5), '0.5×');
  assert.equal(formatZoomLabel(1.44), '1.4×');
});

test('computeDigitalCropRect returns centered crop rectangles for 1x and zoomed frames', () => {
  assert.deepEqual(computeDigitalCropRect(640, 480, 1), {
    sx: 0,
    sy: 0,
    sw: 640,
    sh: 480,
  });
  assert.deepEqual(computeDigitalCropRect(640, 480, 2), {
    sx: 160,
    sy: 120,
    sw: 320,
    sh: 240,
  });
});
