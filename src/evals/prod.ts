// Read-only access to PRODUCTION telemetry (Upstash REST + the read-only token). Used by Studio's local-only routes.
export async function upstash(cmds: unknown[][]): Promise<unknown[]> {
  const url = process.env.KV_REST_API_URL, token = process.env.KV_REST_API_READ_ONLY_TOKEN;
  if (!url || !token) throw new Error('not-connected');
  const r = await fetch(`${url}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(cmds), cache: 'no-store' });
  if (!r.ok) throw new Error(`upstash ${r.status}`);
  return (await r.json() as Array<{ result: unknown }>).map(x => x.result);
}

export function localOnly(host: string | null): boolean {
  return process.env.NODE_ENV !== 'production' && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host ?? '');
}
