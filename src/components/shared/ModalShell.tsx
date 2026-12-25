import React, { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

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
 * Escape-key dismissal, Tab focus trapping, and focus restoration on close.
 */
// Track mounted open modals so Escape closes only the topmost stacked dialog and body scroll locks cleanly.
const openModalStack: symbol[] = [];
let savedBodyOverflow: string | null = null;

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
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const token = Symbol('modal');
    if (openModalStack.length === 0 && typeof document !== 'undefined') {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    openModalStack.push(token);

    const previouslyFocused = document.activeElement as HTMLElement | null;

    // Move initial focus inside dialog if focus is outside
    const container = dialogRef.current;
    if (container && !container.contains(document.activeElement)) {
      const firstFocusable = container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      (firstFocusable || container).focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (openModalStack[openModalStack.length - 1] !== token) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || active === dialogRef.current || !dialogRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !dialogRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      const idx = openModalStack.lastIndexOf(token);
      if (idx !== -1) openModalStack.splice(idx, 1);
      if (openModalStack.length === 0 && typeof document !== 'undefined' && savedBodyOverflow !== null) {
        document.body.style.overflow = savedBodyOverflow;
        savedBodyOverflow = null;
      }
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [open]);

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
