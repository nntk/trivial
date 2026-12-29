import { useEffect, useRef, type RefObject } from 'react';

export const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Shared LIFO overlay stack so nested ModalShell / DiscoveryDrawer / AiTutorDrawer
// layers coordinate Escape, Tab trapping, and body scroll locking without fighting.
const overlayStack: symbol[] = [];
let scrollLockCount = 0;
let savedBodyOverflow: string | null = null;

function isFocusableVisible(el: HTMLElement): boolean {
  if (el.hasAttribute('hidden') || el.closest('[hidden], [inert]')) return false;
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    if (style.position === 'fixed') return true;
  }
  return el.offsetParent !== null;
}

export function getVisibleFocusables(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    isFocusableVisible
  );
}

export interface FocusTrapOptions {
  onEscape?: () => void;
  lockScroll?: boolean;
}

/**
 * Moves initial focus inside `containerRef`, traps Tab/Shift+Tab cycling while `active`
 * (only for the topmost overlay in the shared modal stack), optionally handles Escape and
 * ref-counted body scroll locking, and restores focus on deactivate/unmount.
 */
export function useFocusTrap(
  containerRef: RefObject<HTMLElement | null>,
  active: boolean,
  options?: FocusTrapOptions
): void {
  const onEscapeRef = useRef(options?.onEscape);
  onEscapeRef.current = options?.onEscape;
  const lockScroll = Boolean(options?.lockScroll);

  useEffect(() => {
    if (!active) return;
    const token = Symbol('overlay');
    overlayStack.push(token);

    if (lockScroll && typeof document !== 'undefined') {
      if (scrollLockCount === 0) {
        savedBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
      }
      scrollLockCount += 1;
    }

    const previouslyFocused = document.activeElement as HTMLElement | null;

    const raf = window.requestAnimationFrame(() => {
      if (overlayStack[overlayStack.length - 1] !== token) return;
      const container = containerRef.current;
      if (container && !container.contains(document.activeElement)) {
        const focusables = getVisibleFocusables(container);
        (focusables[0] || container).focus();
      }
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (overlayStack[overlayStack.length - 1] !== token) return;
      if (e.key === 'Escape' && onEscapeRef.current) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onEscapeRef.current();
        return;
      }
      if (e.key !== 'Tab' || !containerRef.current) return;
      const container = containerRef.current;
      const focusables = getVisibleFocusables(container);
      if (focusables.length === 0) {
        e.preventDefault();
        container.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const activeEl = document.activeElement;
      if (e.shiftKey) {
        if (activeEl === first || activeEl === container || !container.contains(activeEl)) {
          e.preventDefault();
          last.focus();
        }
      } else if (activeEl === last || !container.contains(activeEl)) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown, true);
      const idx = overlayStack.lastIndexOf(token);
      if (idx !== -1) overlayStack.splice(idx, 1);
      if (lockScroll && typeof document !== 'undefined') {
        scrollLockCount = Math.max(0, scrollLockCount - 1);
        if (scrollLockCount === 0 && savedBodyOverflow !== null) {
          document.body.style.overflow = savedBodyOverflow;
          savedBodyOverflow = null;
        }
      }
      if (
        overlayStack.length === 0 &&
        previouslyFocused &&
        previouslyFocused.isConnected &&
        typeof previouslyFocused.focus === 'function'
      ) {
        previouslyFocused.focus();
      }
    };
  }, [containerRef, active, lockScroll]);
}
