import { type ReactNode } from 'react';
import { motion, useDragControls, type PanInfo } from 'motion/react';
import { Portal } from './Portal';

interface IosSheetProps {
  ariaLabel: string;
  onClose: () => void;
  dismissible?: boolean;
  header: ReactNode;
  children: ReactNode;
}

/**
 * Native iOS-feeling full-screen sheet with spring slide-up entrance and
 * drag-down-to-dismiss attached strictly to the grabber/header handle so
 * inner scroll content and video controls never conflict.
 */
export function IosSheet({
  ariaLabel,
  onClose,
  dismissible = true,
  header,
  children,
}: IosSheetProps) {
  const dragControls = useDragControls();

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (!dismissible) return;
    if (info.offset.y > 100 || info.velocity.y > 500) {
      onClose();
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
        transition={{ duration: 0.16 }}
      >
        <motion.div
          className="sheet-shell"
          initial={{ y: 42, opacity: 0.96 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32, mass: 0.9 }}
          drag={dismissible ? 'y' : false}
          dragControls={dragControls}
          dragListener={false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.42 }}
          onDragEnd={handleDragEnd}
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
