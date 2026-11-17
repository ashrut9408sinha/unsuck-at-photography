import { put, get } from '@vercel/blob';
import { after } from 'next/server';

// Permanent archive of what users upload: every roasted photo (≤1024px, as the Judge saw it), every battle's two
// photos, and the record that goes with each. Private Blob store (no public URLs); only the server's token reads it.
// Fire-and-forget like telemetry: never delays or breaks a response. Compare stores nothing (its screen promises that).

const ENV = process.env.VERCEL_ENV || 'local';
const on = () => !!process.env.BLOB_READ_WRITE_TOKEN;
const istDay = (t = Date.now()) => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10);
const safe = (s: string) => s.replace(/[^\w-]/g, '').slice(0, 64) || 'x';

function later(fn: () => Promise<unknown>) {
  const run = () => fn().catch(err => console.error('[archive]', err?.message ?? err));
  try { after(run); } catch { void run(); }
}

// Returns the pathname it will be stored at, so the caller can keep it on the record
export function archivePhoto(kind: 'roasts' | 'battles', id: string, base64: string): string | undefined {
  if (!on() || !base64) return undefined;
  const path = `${ENV}/${kind}/${istDay()}/${safe(id)}.jpg`;
  later(() => put(path, Buffer.from(base64, 'base64'), { access: 'private', contentType: 'image/jpeg', allowOverwrite: true }));
  return path;
}

export function archiveRecord(kind: 'roasts' | 'battles', id: string, record: object) {
  if (!on()) return;
  const path = `${ENV}/${kind}/${istDay()}/${safe(id)}.json`;
  later(() => put(path, JSON.stringify(record), { access: 'private', contentType: 'application/json', allowOverwrite: true }));
}

export async function readArchived(path: string): Promise<Uint8Array | null> {
  if (!on() || !/^[\w/-]+\.(jpg|json)$/.test(path)) return null;
  const r = await get(path, { access: 'private' });
  if (!r || r.statusCode !== 200) return null;
  return new Uint8Array(await new Response(r.stream).arrayBuffer());
}
