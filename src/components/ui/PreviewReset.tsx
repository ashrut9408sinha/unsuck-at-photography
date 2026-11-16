'use client';

import { useEffect } from 'react';

// Studio's "Start as a new user" opens the app with ?preview=1&fresh=<ts>: forget this device's
// Unsuck data (name, battles, stats, welcome seen) so the first-time experience plays again.
export default function PreviewReset() {
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('preview') !== '1' || !q.get('fresh')) return;
    try {
      const key = `unsuck_fresh_${q.get('fresh')}`;
      if (sessionStorage.getItem(key)) return; // once per click
      sessionStorage.setItem(key, '1');
      for (const k of Object.keys(localStorage)) if (k.startsWith('unsuck_')) localStorage.removeItem(k);
      if (window.location.pathname === '/') window.location.replace('/welcome?preview=1');
    } catch { /* storage blocked */ }
  }, []);
  return null;
}
