/**
 * Locks down viewport pinch-zoom and trackpad Ctrl+wheel zoom across the
 * iOS PWA shell without blocking JS multi-touch listeners (e.g. camera pinch)
 * or double-tap-to-heart gestures inside MomentDeck.
 */
export function initPreventAppZoom(): () => void {
  if (typeof document === 'undefined') {
    return () => {};
  }

  const preventGesture = (event: Event) => {
    if (event.cancelable) {
      event.preventDefault();
    }
  };

  const preventMultiTouchZoom = (event: TouchEvent) => {
    if (event.touches.length > 1 && event.cancelable) {
      event.preventDefault();
    }
  };

  const preventCtrlWheelZoom = (event: WheelEvent) => {
    if (event.ctrlKey && event.cancelable) {
      event.preventDefault();
    }
  };

  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });
  document.addEventListener('gestureend', preventGesture, { passive: false });
  document.addEventListener('touchmove', preventMultiTouchZoom, { passive: false });
  document.addEventListener('wheel', preventCtrlWheelZoom, { passive: false });

  return () => {
    document.removeEventListener('gesturestart', preventGesture);
    document.removeEventListener('gesturechange', preventGesture);
    document.removeEventListener('gestureend', preventGesture);
    document.removeEventListener('touchmove', preventMultiTouchZoom);
    document.removeEventListener('wheel', preventCtrlWheelZoom);
  };
}
