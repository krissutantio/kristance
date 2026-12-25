import { useRef, type ReactNode } from 'react';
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
 * Native iOS-feeling full-screen sheet with spring slide-up entrance,
 * grabber/header pull-down-to-dismiss, and left-edge slide-to-go-back gesture
 * (ignoring <canvas> elements so drawing near the edge stays smooth).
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
  const edgeBackdropOpacity = useTransform(edgeX, [0, 320], [1, 0.25]);
  const edgeSwipeRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    locked: boolean;
    cancelled: boolean;
  } | null>(null);
  const closingRef = useRef(false);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (!dismissible || closingRef.current) return;
    if (info.offset.y > 100 || info.velocity.y > 500) {
      closingRef.current = true;
      onClose();
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!dismissible || closingRef.current || e.touches.length !== 1) return;
    const touch = e.touches[0];
    if (!touch || touch.clientX > EDGE_START_PX) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('canvas')) return;

    edgeSwipeRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: Date.now(),
      locked: false,
      cancelled: false,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const state = edgeSwipeRef.current;
    if (!state || state.cancelled || e.touches.length !== 1) return;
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
    const velocity = currentX / dt; // px / ms
    const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
    const shouldClose =
      !cancelled && (currentX > Math.min(110, vw * 0.28) || velocity > 0.45);

    if (shouldClose && !closingRef.current) {
      closingRef.current = true;
      void animate(edgeX, vw, {
        duration: 0.16,
        ease: [0.32, 0.72, 0, 1],
      }).then(() => {
        onClose();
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
        style={{ opacity: edgeBackdropOpacity }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
      >
        <motion.div
          className="sheet-shell"
          style={{ x: edgeX }}
          initial={{ y: 42, opacity: 0.96 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32, mass: 0.9 }}
          drag={dismissible ? 'y' : false}
          dragControls={dragControls}
          dragListener={false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.42 }}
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
