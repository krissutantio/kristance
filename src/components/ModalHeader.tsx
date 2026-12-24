import type { ReactNode } from 'react';
import { ChevronLeft, X } from 'lucide-react';

interface ModalHeaderProps {
  title: string;
  subtitle?: string;
  leftLabel?: string;
  leftIcon?: 'back' | 'close';
  leftDisabled?: boolean;
  onLeftClick: () => void;
  rightSlot?: ReactNode;
  dark?: boolean;
}

export function ModalHeader({
  title,
  subtitle,
  leftLabel = 'Back',
  leftIcon = 'back',
  leftDisabled = false,
  onLeftClick,
  rightSlot,
  dark = false,
}: ModalHeaderProps) {
  return (
    <header className={`modal-topbar ${dark ? 'dark' : ''}`}>
      <button
        type="button"
        className={`modal-nav-btn ${dark ? 'dark' : ''}`}
        disabled={leftDisabled}
        onClick={onLeftClick}
        aria-label={leftLabel}
      >
        {leftIcon === 'back' ? (
          <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
        ) : (
          <X size={18} strokeWidth={2.2} aria-hidden="true" />
        )}
        <span>{leftLabel}</span>
      </button>

      <div className="modal-topbar-center">
        <h2 className="modal-topbar-title">{title}</h2>
        {subtitle && <p className="modal-topbar-sub">{subtitle}</p>}
      </div>

      <div className="modal-topbar-right">{rightSlot}</div>
    </header>
  );
}
