// The Judge's version history. Bump this list whenever the critic's prompt, model, formula or library changes.
// Roasts are stamped with the version that produced them (older ones are matched by time), so every eval
// result is attributed to a version and Go live can show whether each change made the Judge better.
// fromEval: set when this version exists because the eval agent found a problem
export interface JudgeVersion { id: string; since: string; title: string; changes: string[]; minor?: boolean; fromEval?: { found: string; fixed: string } }

export const JUDGE_VERSIONS: JudgeVersion[] = [
  { id: 'v1', since: '2026-11-17T00:31:00+05:30', title: 'Two-model roast', changes: ['Gemini 4 Argon writes score + fixes; 3.5 Flash-Lite writes the roast line', 'Move diagram'] },
  { id: 'v2', since: '2026-11-17T00:51:00+05:30', title: 'Score formula + concept library', changes: ['Six weighted criteria with a weakest-link cap', '~40-concept library, three areas', 'EXIF-aware fixes, praise / no-notes'] },
  { id: 'v3', since: '2026-11-17T01:47:00+05:30', title: 'One judging everywhere', changes: ['Temperature 0', 'Per-photo memory (tolerant fingerprint)', 'Battles and compares decided by the shared scores'] },
  { id: 'v4', since: '2026-11-17T09:46:00+05:30', title: 'Photo memory fixed', changes: ['Exact image hash; near-copies need a pixel check (v3 could reuse another photo’s critique)'],
    fromEval: { found: '6 of 12 roasts were critiques of a different photo (photo memory mixed up dark photos)', fixed: 'Photo memory matches exact images; near-copies must pass a pixel check' } },
  { id: 'v5', since: '2026-11-17T11:08:00+05:30', title: 'Grounding + exact concepts', changes: ['Writes what it sees first', 'Exact concept names, area per fix', 'Generic phrasing banned'],
    fromEval: { found: 'Fix concepts didn’t match the library; some fixes were generic', fixed: 'Judge states what it sees first; exact concept names; generic phrasing banned' } },
  { id: 'v6', since: '2026-11-17T11:16:00+05:30', title: 'Backup for slow critiques', changes: ['3.1 Pro joins after 12 s; first answer wins'], minor: true },
  { id: 'v7', since: '2026-11-17T20:00:00+05:30', title: 'Colour-aware photo memory', changes: ['A B&W edit is no longer treated as its colour original'] },
  { id: 'v8', since: '2026-11-17T20:21:00+05:30', title: 'Three-area repair', changes: ['Duplicate-area fixes are replaced from a missing area'],
    fromEval: { found: 'Some roasts gave three fixes from the same area (e.g. three composition fixes)', fixed: 'Duplicate-area fixes are automatically replaced from a missing area' } },
  { id: 'v9', since: '2026-11-17T23:25:00+05:30', title: 'Six new visual fix cards', changes: ['Picks up to 2 visual cards per roast: spot the distraction, level it, exposure preview, light direction, colour preview, steady shot', 'Chosen from what 276 real fixes most often were'] },
  { id: 'v10', since: '2026-11-19T03:48:00+05:30', title: 'Biggest problem first; stricter about what is visible', changes: ['Names the one thing hurting the photo most; fix 1 must address it', 'Checks a technical flaw is visibly there before claiming it', 'Ambiguous shapes and bright reflections are not guessed into objects'],
    fromEval: { found: 'Top fix was sometimes a minor polish while a bigger problem stood (3 of 22); a few roasts named things not in the photo, e.g. a reflection read as paper', fixed: 'Judge names the worst problem first and fixes it first; claims only clearly visible things and checks technical flaws before naming them' } },
];

export const CURRENT_JUDGE = JUDGE_VERSIONS[JUDGE_VERSIONS.length - 1].id;

export function versionAt(ts: number): string {
  let v = JUDGE_VERSIONS[0].id;
  for (const j of JUDGE_VERSIONS) if (Date.parse(j.since) <= ts) v = j.id;
  return v;
}
