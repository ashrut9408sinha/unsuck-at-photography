// The Judge's version history. Bump this list whenever the critic's prompt, model, formula or library changes.
// Roasts are stamped with the version that produced them (older ones are matched by time), so every eval
// result is attributed to a version and Go live can show whether each change made the Judge better.
export interface JudgeVersion { id: string; since: string; title: string; changes: string[]; minor?: boolean }

export const JUDGE_VERSIONS: JudgeVersion[] = [
  { id: 'v1', since: '2026-11-17T00:31:00+05:30', title: 'Two-model roast', changes: ['Gemini 4 Argon writes score + fixes; 3.5 Flash-Lite writes the roast line', 'Move diagram'] },
  { id: 'v2', since: '2026-11-17T00:51:00+05:30', title: 'Score formula + concept library', changes: ['Six weighted criteria with a weakest-link cap', '~40-concept library, three areas', 'EXIF-aware fixes, praise / no-notes'] },
  { id: 'v3', since: '2026-11-17T01:47:00+05:30', title: 'One judging everywhere', changes: ['Temperature 0', 'Per-photo memory (tolerant fingerprint)', 'Battles and compares decided by the shared scores'] },
  { id: 'v4', since: '2026-11-17T09:46:00+05:30', title: 'Photo memory fixed', changes: ['Exact image hash; near-copies need a pixel check (v3 could reuse another photo’s critique)'] },
  { id: 'v5', since: '2026-11-17T11:08:00+05:30', title: 'Grounding + exact concepts', changes: ['Writes what it sees first', 'Exact concept names, area per fix', 'Generic phrasing banned'] },
  { id: 'v6', since: '2026-11-17T11:16:00+05:30', title: 'Backup for slow critiques', changes: ['3.1 Pro joins after 12 s; first answer wins'], minor: true },
  { id: 'v7', since: '2026-11-17T20:00:00+05:30', title: 'Colour-aware photo memory', changes: ['A B&W edit is no longer treated as its colour original'] },
  { id: 'v8', since: '2026-11-17T20:21:00+05:30', title: 'Three-area repair', changes: ['Duplicate-area fixes are replaced from a missing area'] },
];

export const CURRENT_JUDGE = JUDGE_VERSIONS[JUDGE_VERSIONS.length - 1].id;

export function versionAt(ts: number): string {
  let v = JUDGE_VERSIONS[0].id;
  for (const j of JUDGE_VERSIONS) if (Date.parse(j.since) <= ts) v = j.id;
  return v;
}
