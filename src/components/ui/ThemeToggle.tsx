'use client';

import { useEffect, useState } from 'react';
import { track } from '@/lib/track';

const KEY = 'unsuck_theme';

// Runs before first paint (in <head>), so the page never flashes the wrong theme
export const THEME_SCRIPT = `try{var t=localStorage.getItem('${KEY}');if(t!=='dark'&&t!=='light')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t;}catch(e){}`;

// Small moon/sun button. Follows the phone until tapped, then remembers the choice.
export default function ThemeToggle() {
  const [dark, setDark] = useState<boolean | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setDark(document.documentElement.dataset.theme === 'dark'); }, []);
  const flip = () => {
    const next = !dark;
    track('theme_toggle');
    document.documentElement.dataset.theme = next ? 'dark' : 'light';
    try { localStorage.setItem(KEY, next ? 'dark' : 'light'); } catch { /* private mode */ }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next ? '#141210' : '#E14A1E');
    setDark(next);
  };
  return (
    <button type="button" onClick={flip} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} aria-pressed={!!dark}
      className="w-10 h-10 rounded-full border-2 border-ink/25 flex items-center justify-center text-ink/75 touch-manipulation">
      {dark ? (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2.5M12 19.5V22M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2 12h2.5M19.5 12H22M4.2 19.8L6 18M18 6l1.8-1.8" /></svg>
      ) : (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>
      )}
    </button>
  );
}
