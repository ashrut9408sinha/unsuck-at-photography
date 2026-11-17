'use client';

import { EventName } from '@/lib/events';

// Anonymous product analytics: a random device id (no name, no email) + an event name, sent as a beacon.
// Never blocks or breaks the app; skipped in Studio preview and local development.
const DID_KEY = 'unsuck_did';

// Kept in localStorage AND a first-party cookie: some in-app browsers wipe one but not the other
function deviceId(): string | null {
  try {
    const fromCookie = document.cookie.match(/(?:^|; )unsuck_did=([0-9a-f-]{36})/i)?.[1];
    let d = localStorage.getItem(DID_KEY) || fromCookie || null;
    if (!d) d = crypto.randomUUID();
    localStorage.setItem(DID_KEY, d);
    if (fromCookie !== d) document.cookie = `unsuck_did=${d}; max-age=${60 * 60 * 24 * 400}; path=/; samesite=lax; secure`;
    return d;
  } catch { return null; }
}

// Sent with API calls so the server can rate-limit per device (the id is random and anonymous)
export function deviceHeaders(): Record<string, string> {
  const d = typeof window !== 'undefined' ? deviceId() : null;
  return d ? { 'x-unsuck-did': d } : {};
}

// Your own phones and test browsers don't count: open the app once with ?internal=1 to mark a device
function isInternal(): boolean {
  try {
    const q = new URLSearchParams(window.location.search);
    if (q.get('internal') === '1') localStorage.setItem('unsuck_internal', '1');
    if (q.get('internal') === '0') localStorage.removeItem('unsuck_internal');
    return localStorage.getItem('unsuck_internal') === '1';
  } catch { return false; }
}

export function track(e: EventName) {
  try {
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).get('preview') === '1' || isInternal()) return;
    const d = deviceId(); if (!d) return;
    const body = JSON.stringify({ d, e });
    if (navigator.sendBeacon) navigator.sendBeacon('/api/t', new Blob([body], { type: 'application/json' }));
    else fetch('/api/t', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {});
  } catch { /* analytics must never break the app */ }
}
