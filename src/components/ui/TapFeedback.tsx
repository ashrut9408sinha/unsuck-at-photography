'use client';

import { useEffect } from 'react';
import { track } from '@/lib/track';

// Every press feels physical: a short vibration where the browser allows it (Android; iOS Safari doesn't),
// The press squish itself is CSS (globals.css).
export default function TapFeedback() {
  useEffect(() => { track('app_open'); }, []);
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.('button, a, label, [data-press]') as HTMLElement | null;
      if (!el || (el as HTMLButtonElement).disabled) return;
      try { navigator.vibrate?.(8); } catch { /* not allowed */ }
    };
    document.addEventListener('pointerdown', down, { passive: true });
    return () => document.removeEventListener('pointerdown', down);
  }, []);
  return null;
}
