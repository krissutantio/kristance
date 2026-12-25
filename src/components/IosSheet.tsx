import { useEffect, useRef, type ReactNode } from 'react';
import {
  animate,
  motion,
  useDragControls,
  useMotionValue,
  useTransform,
  type PanInfo,
} from 'motion/react';
import { Portal } from './Portal';

interface IosSheetProps {
  ariaLabel: string;
  onClose: () => void;
  dismissible?: boolean;
  header: ReactNode;
  children: ReactNode;
}

const EDGE_START_PX = 36;

/**
 * Native iOS-feeling full-screen sheet with bottom-edge spring presentation,
 * 1:1 pull-down-to-dismiss on the grabber/header, left-edge slide-to-go-back
 * (ignoring <canvas> elements), Escape key close, and focus restoration.
 */
export function IosSheet({
  ariaLabel,
  onClose,
  dismissible = true,
  header,
  children,
}: IosSheetProps) {
  const dragControls = useDragControls();
  const edgeX = useMotionValue(0);
  const dragY = useMotionValue(0);
  const scrimOpacity = useTransform(() => {
    const xRatio = Math.min(1, Math.max(0, edgeX.get()) / 320);
    const yRatio = Math.min(1, Math.max(0, dragY.get()) / 420);
    return Math.max(0.18, 1 - Math.max(xRatio, yRatio) * 0.78);
  });
  const sheetRadius = useTransform(() => {
    const y = Math.max(0, dragY.get());
    const x = Math.max(0, edgeX.get());
    const pull = Math.max(y, x * 0.6);
    return Math.min(28, 18 + pull * 0.04);
  });

  const edgeSwipeRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    locked: boolean;
    cancelled: boolean;
  } | null>(null);
  const closingRef = useRef(false);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const shell = shellRef.current;
    if (shell && !shell.contains(document.activeElement)) {
      shell.focus({ preventScroll: true });
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible && !closingRef.current) {
        e.stopPropagation();
        closingRef.current = true;
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [dismissible]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (!dismissible || closingRef.current) return;
    if (info.offset.y > 100 || info.velocity.y > 480) {
      closingRef.current = true;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
      void animate(dragY, vh, {
        duration: 0.2,
        ease: [0.32, 0.72, 0, 1],
      }).then(() => {
        onCloseRef.current();
      });
    } else {
      void animate(dragY, 0, {
        type: 'spring',
        stiffness: 420,
        damping: 36,
      });
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) {
      if (edgeSwipeRef.current) edgeSwipeRef.current.cancelled = true;
      return;
    }
    if (!dismissible || closingRef.current) return;
    const touch = e.touches[0];
    if (!touch || touch.clientX > EDGE_START_PX) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('canvas, [data-no-edge-swipe="true"]')) return;

    edgeSwipeRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: Date.now(),
      locked: false,
      cancelled: false,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) {
      if (edgeSwipeRef.current) edgeSwipeRef.current.cancelled = true;
      return;
    }
    const state = edgeSwipeRef.current;
    if (!state || state.cancelled) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dx = touch.clientX - state.startX;
    const dy = touch.clientY - state.startY;

    if (!state.locked) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
        state.cancelled = true;
        return;
      }
      if (dx > 10 && dx > Math.abs(dy) * 1.25) {
        state.locked = true;
      } else {
        return;
      }
    }

    edgeX.set(Math.max(0, dx));
  };

  const finishEdgeSwipe = (cancelled = false) => {
    const state = edgeSwipeRef.current;
    edgeSwipeRef.current = null;
    if (!state || !state.locked) return;

    const currentX = edgeX.get();
    const dt = Math.max(1, Date.now() - state.startTime);
    const velocity = currentX / dt;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
    const shouldClose =
      !cancelled && (currentX > Math.min(110, vw * 0.28) || velocity > 0.45);

    if (shouldClose && !closingRef.current) {
      closingRef.current = true;
      void animate(edgeX, vw, {
        duration: 0.18,
        ease: [0.32, 0.72, 0, 1],
      }).then(() => {
        onCloseRef.current();
      });
    } else {
      void animate(edgeX, 0, {
        type: 'spring',
        stiffness: 420,
        damping: 36,
      });
    }
  };

  return (
    <Portal>
      <motion.div
        className="sheet-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
      >
        <motion.div
          className="sheet-backdrop-scrim"
          aria-hidden="true"
          style={{ opacity: scrimOpacity }}
        />

        <motion.div
          ref={shellRef}
          tabIndex={-1}
          className="sheet-shell"
          style={{
            x: edgeX,
            y: dragY,
            borderTopLeftRadius: sheetRadius,
            borderTopRightRadius: sheetRadius,
          }}
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%', transition: { duration: 0.22, ease: [0.32, 0.72, 0, 1] } }}
          transition={{ type: 'spring', stiffness: 380, damping: 36, mass: 0.9 }}
          drag={dismissible ? 'y' : false}
          dragControls={dragControls}
          dragListener={false}
          dragConstraints={{ top: 0 }}
          dragElastic={{ top: 0.04, bottom: 0.92 }}
          onDragEnd={handleDragEnd}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={() => finishEdgeSwipe(false)}
          onTouchCancel={() => finishEdgeSwipe(true)}
        >
          <div
            className="sheet-drag-handle"
            onPointerDown={(e) => {
              if (dismissible) dragControls.start(e);
            }}
          >
            <div className="sheet-grabber-bar" aria-hidden="true">
              <span className="sheet-grabber" />
            </div>
            {header}
          </div>

          <div className="ios-content">{children}</div>
        </motion.div>
      </motion.div>
    </Portal>
  );
}
