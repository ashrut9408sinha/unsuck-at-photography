import fs from 'node:fs/promises';
import path from 'node:path';
import { roastDeep, roastFast } from '@/lib/claude';
import { runEvals, type Roast, type EvalRun } from '@/evals/agent';
import { CURRENT_JUDGE } from '@/evals/versions';

// The fixed exam: the SAME photos every time, judged fresh (never from the photo memory) and graded the same way,
// so two Judge versions can be compared fairly. Photos are local files (good, ordinary and deliberately ruined).
const HOME = process.env.HOME ?? '';
const P = `${HOME}/after-images/after-images-work/previews/`;
export const BENCHMARK = [
  { id: 'gallery', file: `${HOME}/unsuck-at-photography/public/ftue/1a100b0eff.jpg`, kind: 'strong' },
  { id: 'chai', file: `${HOME}/unsuck-at-photography/public/ftue/4b8be598ef.jpg`, kind: 'good' },
  { id: 'boat', file: `${P}1814417bb5.jpg`, kind: 'good' },
  { id: 'car', file: `${P}0e0281fe14.jpg`, kind: 'ordinary' },
  { id: 'night-fire', file: `${P}c72d3acc87.jpg`, kind: 'dark' },
  { id: 'flower-seller', file: `${P}4674224293.jpg`, kind: 'busy colour' },
];
const DIR = path.join(process.cwd(), 'evals', 'results');

export async function runBenchmark(key: string): Promise<EvalRun & { benchmark: true; judgeVersion: string }> {
  const photos = await Promise.all(BENCHMARK.map(async b => ({ id: b.id, b64: (await fs.readFile(b.file)).toString('base64') })));
  const out = await judgeFresh(key, photos, 'bench');
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(path.join(DIR, `bench-${CURRENT_JUDGE}-${Date.now()}.json`), JSON.stringify(out, null, 1));
  return out;
}

// Judge the given photos fresh with the current Judge and grade them (benchmark, or a re-test of past failures)
export async function judgeFresh(key: string, photos: Array<{ id: string; b64: string }>, prefix: string): Promise<EvalRun & { benchmark: true; judgeVersion: string }> {
  const roasts: Roast[] = []; const thumbs = new Map<string, string>();
  for (const b of photos) {
    const b64 = b.b64;
    const [deep, fast] = await Promise.all([roastDeep(b64, 'friend'), roastFast(b64, 'friend')]);
    const id = `${prefix}-${b.id}`;
    thumbs.set(id, b64);
    roasts.push({ id, ts: Date.now(), score: deep.score, criteria: deep.criteria, roastLine: fast.roastLine, fixes: deep.fixes.map(f => ({ concept: f.concept, fix: f.fix })), praise: deep.praise, move: deep.move ? `${deep.move.action} ${deep.move.dir}` : undefined, frame: deep.frame?.technique } as Roast);
  }
  const run = await runEvals({ roasts, thumb: async id => thumbs.get(id) ?? null, budgetInr: 3, key, save: false });
  return { ...run, benchmark: true as const, judgeVersion: CURRENT_JUDGE };
}

// One row per benchmarked version: overall pass rate and each check, on the same photos
export async function benchmarkHistory() {
  let files: string[] = [];
  try { files = (await fs.readdir(DIR)).filter(f => f.startsWith('bench-')).sort(); } catch { return []; }
  const rows = [];
  for (const f of files) {
    try {
      const r = JSON.parse(await fs.readFile(path.join(DIR, f), 'utf8'));
      rows.push({ version: r.judgeVersion, at: r.at, n: r.n, passRate: r.passRate, byCheck: r.byCheck, spentInr: r.spentInr });
    } catch { /* skip */ }
  }
  return rows;
}
