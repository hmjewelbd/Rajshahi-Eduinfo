import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const INTERACTIVE_SELECTOR =
  'a[href], button:not(:disabled), [role="button"], summary, label, [tabindex]:not([tabindex="-1"])';

const NATIVE_CURSOR_SELECTOR =
  'input, textarea, select, option, [contenteditable="true"], iframe, video, canvas, [data-native-cursor="true"]';

/**
 * Desktop-only transparent color-inverted optical cursor (`mix-blend-mode: difference`).
 * - Automatically disabled on touch devices & reduced-motion preference.
 * - Immediately restores native cursor and fades out over form inputs, selects, iframes, and canvases.
 * - Zero React re-renders per mousemove; demand-driven rAF loop pauses when idle.
 */
export function InvertedCursor() {
  const [enabled, setEnabled] = useState(false);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const pointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const evaluate = () => {
      setEnabled(pointerQuery.matches && !motionQuery.matches);
    };

    evaluate();
    pointerQuery.addEventListener?.('change', evaluate);
    motionQuery.addEventListener?.('change', evaluate);
    return () => {
      pointerQuery.removeEventListener?.('change', evaluate);
      motionQuery.removeEventListener?.('change', evaluate);
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      document.documentElement.classList.remove('reh-inverted-cursor-active');
      return;
    }

    const root = document.documentElement;
    root.classList.add('reh-inverted-cursor-active');

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;
    let visible = false;
    let overNative = false;
    let isInteractive = false;
    let isPressed = false;
    let rafId = 0;

    const applyStyles = () => {
      const ring = ringRef.current;
      const dot = dotRef.current;
      const shouldShow = visible && !overNative;

      if (ring) {
        const size = isInteractive ? 44 : 26;
        const scale = isPressed ? 0.82 : 1;
        ring.style.width = `${size}px`;
        ring.style.height = `${size}px`;
        ring.style.transform = `translate3d(${currentX}px, ${currentY}px, 0) translate(-50%, -50%) scale(${scale})`;
        ring.style.opacity = shouldShow ? '1' : '0';
      }

      if (dot) {
        const scale = isPressed ? 1.35 : isInteractive ? 0 : 1;
        dot.style.transform = `translate3d(${targetX}px, ${targetY}px, 0) translate(-50%, -50%) scale(${scale})`;
        dot.style.opacity = shouldShow ? '1' : '0';
      }
    };

    const tick = () => {
      const dx = targetX - currentX;
      const dy = targetY - currentY;
      if (Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) {
        currentX = targetX;
        currentY = targetY;
        applyStyles();
        rafId = 0;
        return;
      }
      currentX += dx * 0.28;
      currentY += dy * 0.28;
      applyStyles();
      rafId = window.requestAnimationFrame(tick);
    };

    const scheduleFrame = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const updateTargetFlags = (el: EventTarget | null) => {
      if (!(el instanceof Element)) {
        overNative = false;
        isInteractive = false;
        return;
      }
      overNative = Boolean(el.closest(NATIVE_CURSOR_SELECTOR));
      isInteractive = !overNative && Boolean(el.closest(INTERACTIVE_SELECTOR));
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') {
        visible = false;
        applyStyles();
        return;
      }
      const wasHidden = !visible;
      targetX = e.clientX;
      targetY = e.clientY;
      if (wasHidden) {
        currentX = targetX;
        currentY = targetY;
      }
      visible = true;
      updateTargetFlags(e.target);
      if (wasHidden || overNative) {
        applyStyles();
      }
      scheduleFrame();
    };

    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      updateTargetFlags(e.target);
      applyStyles();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      isPressed = true;
      updateTargetFlags(e.target);
      applyStyles();
    };

    const onPointerUp = () => {
      isPressed = false;
      applyStyles();
    };

    const onPointerLeaveWindow = () => {
      visible = false;
      isPressed = false;
      applyStyles();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        visible = false;
        isPressed = false;
        applyStyles();
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerover', onPointerOver, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    document.addEventListener('mouseleave', onPointerLeaveWindow);
    window.addEventListener('blur', onPointerLeaveWindow);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      root.classList.remove('reh-inverted-cursor-active');
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerover', onPointerOver);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('mouseleave', onPointerLeaveWindow);
      window.removeEventListener('blur', onPointerLeaveWindow);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [enabled]);

  if (!enabled || typeof document === 'undefined') return null;

  return createPortal(
    <>
      <div
        ref={ringRef}
        aria-hidden="true"
        className="reh-inverted-cursor-ring no-print"
      />
      <div
        ref={dotRef}
        aria-hidden="true"
        className="reh-inverted-cursor-dot no-print"
      />
    </>,
    document.body
  );
}
