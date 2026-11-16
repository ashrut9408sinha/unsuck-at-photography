'use client';

import { useEffect } from 'react';

// Every press feels physical: a short vibration where the browser allows it (Android; iOS Safari doesn't),
// and a little up-down bounce on big round targets. The press squish itself is CSS (globals.css).
export default function TapFeedback() {
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.('button, a, label, [data-press]') as HTMLElement | null;
      if (!el || (el as HTMLButtonElement).disabled) return;
      try { navigator.vibrate?.(8); } catch { /* not allowed */ }
      if (el.classList.contains('rounded-full') && el.offsetWidth >= 120) {
        el.classList.remove('tap-bounce');
        void el.offsetWidth; // restart the animation
        el.classList.add('tap-bounce');
      }
    };
    document.addEventListener('pointerdown', down, { passive: true });
    return () => document.removeEventListener('pointerdown', down);
  }, []);
  return null;
}
