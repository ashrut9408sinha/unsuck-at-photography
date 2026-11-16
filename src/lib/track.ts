'use client';

import { EventName } from '@/lib/events';

// Anonymous product analytics: a random device id (no name, no email) + an event name, sent as a beacon.
// Never blocks or breaks the app; skipped in Studio preview and local development.
const DID_KEY = 'unsuck_did';

function deviceId(): string | null {
  try {
    let d = localStorage.getItem(DID_KEY);
    if (!d) { d = crypto.randomUUID(); localStorage.setItem(DID_KEY, d); }
    return d;
  } catch { return null; }
}

// Sent with API calls so the server can rate-limit per device (the id is random and anonymous)
export function deviceHeaders(): Record<string, string> {
  const d = typeof window !== 'undefined' ? deviceId() : null;
  return d ? { 'x-unsuck-did': d } : {};
}

export function track(e: EventName) {
  try {
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).get('preview') === '1') return;
    const d = deviceId(); if (!d) return;
    const body = JSON.stringify({ d, e });
    if (navigator.sendBeacon) navigator.sendBeacon('/api/t', new Blob([body], { type: 'application/json' }));
    else fetch('/api/t', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {});
  } catch { /* analytics must never break the app */ }
}
