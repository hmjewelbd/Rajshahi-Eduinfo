import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const INTERACTIVE_SELECTOR =
  'a[href], button:not(:disabled), [role="button"], summary, label, [tabindex]:not([tabindex="-1"])';

const NATIVE_CURSOR_SELECTOR =
  'input, textarea, select, option, [contenteditable="true"], iframe, video, canvas, [data-native-cursor="true"]';

const ARROW_PATH = 'M4 2 L4 19.4 L8.5 15.1 L11.8 21.8 L14.4 20.5 L11.1 13.8 L17.4 13.8 Z';
const HAND_PATH =
  'M9 2c-.9 0-1.6.7-1.6 1.6v8.1l-2.1-1.9c-.6-.6-1.6-.6-2.2 0-.6.6-.6 1.6-.1 2.2l4.8 6c.7.9 1.8 1.5 3 1.5h4.7c2.3 0 4.2-1.9 4.2-4.2v-5c0-.8-.7-1.5-1.5-1.5-.5 0-.9.2-1.2.6-.1-.8-.8-1.4-1.6-1.4-.5 0-.9.2-1.2.6-.1-.8-.8-1.4-1.6-1.4-.4 0-.8.2-1.1.5V3.6C10.6 2.7 9.9 2 9 2z';

const ARROW_HOTSPOT = { x: 4, y: 2 };
const HAND_HOTSPOT = { x: 9, y: 2 };

/**
 * Desktop inverted-glass cursor matching the exact classic native arrow & pointing hand shape/size.
 * - Lens (`backdrop-filter: invert(1)`) and crisp hairline outline SVG are SIBLINGS mounted directly
 *   under `document.body` so no CSS `filter` creates a backdrop-root that blocks inversion in Brave/Chrome.
 * - Works even when OS/Brave has `prefers-reduced-motion: reduce`.
 * - Restores native cursor immediately over inputs, textareas, selects, iframes, and touchscreens.
 */
export function InvertedCursor() {
  const [mounted, setMounted] = useState(false);
  const [handMode, setHandMode] = useState(false);
  const lensRef = useRef<HTMLDivElement | null>(null);
  const outlineRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setMounted(true);

    const root = document.documentElement;
    const fineQuery = window.matchMedia?.('(any-pointer: fine)');
    let cursorClassActive = false;

    const setCursorActive = (active: boolean) => {
      if (cursorClassActive === active) return;
      cursorClassActive = active;
      if (active) root.classList.add('reh-inverted-cursor-active');
      else root.classList.remove('reh-inverted-cursor-active');
    };

    if (fineQuery?.matches) {
      setCursorActive(true);
    }

    let x = -100;
    let y = -100;
    let visible = false;
    let overNative = false;
    let isInteractive = false;
    let lastHandState = false;
    let isPressed = false;
    let rafId = 0;

    const applyStyles = () => {
      const lens = lensRef.current;
      const outline = outlineRef.current;
      const shouldShow = visible && !overNative;
      const hotspot = isInteractive ? HAND_HOTSPOT : ARROW_HOTSPOT;
      const scale = isPressed ? 0.9 : 1;
      const tx = `translate3d(${x - hotspot.x}px, ${y - hotspot.y}px, 0) scale(${scale})`;
      const origin = `${hotspot.x}px ${hotspot.y}px`;
      const opacity = shouldShow ? '1' : '0';

      if (lens) {
        lens.style.transform = tx;
        lens.style.transformOrigin = origin;
        lens.style.opacity = opacity;
        if (isInteractive) {
          lens.classList.add('is-hand');
          lens.classList.remove('is-arrow');
        } else {
          lens.classList.add('is-arrow');
          lens.classList.remove('is-hand');
        }
      }

      if (outline) {
        outline.style.transform = tx;
        outline.style.transformOrigin = origin;
        outline.style.opacity = opacity;
      }

      if (lastHandState !== isInteractive) {
        lastHandState = isInteractive;
        setHandMode(isInteractive);
      }
    };

    const scheduleApply = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          applyStyles();
        });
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

    const handleMove = (clientX: number, clientY: number, target: EventTarget | null) => {
      setCursorActive(true);
      x = clientX;
      y = clientY;
      visible = true;
      updateTargetFlags(target);
      scheduleApply();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        visible = false;
        setCursorActive(false);
        scheduleApply();
        return;
      }
      handleMove(e.clientX, e.clientY, e.target);
    };

    const onMouseMove = (e: MouseEvent) => {
      handleMove(e.clientX, e.clientY, e.target);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        visible = false;
        setCursorActive(false);
        scheduleApply();
        return;
      }
      setCursorActive(true);
      x = e.clientX;
      y = e.clientY;
      visible = true;
      isPressed = true;
      updateTargetFlags(e.target);
      applyStyles();
    };

    const onPointerUp = () => {
      isPressed = false;
      applyStyles();
    };

    const onLeave = () => {
      visible = false;
      isPressed = false;
      applyStyles();
    };

    const onVisibilityChange = () => {
      if (document.hidden) onLeave();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    window.addEventListener('blur', onLeave);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      setCursorActive(false);
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('mouseleave', onLeave);
      window.removeEventListener('blur', onLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <>
      <div
        ref={lensRef}
        aria-hidden="true"
        className="reh-inverted-cursor-lens is-arrow no-print"
      />
      <svg
        ref={outlineRef}
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="reh-inverted-cursor-outline no-print"
      >
        <path
          d={handMode ? HAND_PATH : ARROW_PATH}
          fill="none"
          stroke="rgba(255,255,255,0.62)"
          strokeWidth="1.05"
          strokeLinejoin="round"
        />
      </svg>
    </>,
    document.body
  );
}
