import React, { useRef } from 'react';
import { useFocusTrap } from '../../hooks/useFocusTrap';

export interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  backdropClassName?: string;
  dialogClassName?: string;
  children: React.ReactNode;
}

/**
 * Accessible dialog wrapper with `role="dialog"`, `aria-modal="true"`,
 * unified stacked Escape-key dismissal, Tab focus trapping, body scroll lock,
 * and focus restoration on close.
 */
export function ModalShell({
  open,
  onClose,
  ariaLabel,
  ariaLabelledBy,
  backdropClassName = 'fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]',
  dialogClassName = 'w-full max-w-lg rounded-2xl bg-surface border border-line shadow-2xl',
  children
}: ModalShellProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, open, { onEscape: onClose, lockScroll: true });

  if (!open) return null;

  return (
    <div className={backdropClassName} onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        tabIndex={-1}
        className={dialogClassName}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
