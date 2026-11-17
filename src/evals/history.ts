import fs from 'node:fs/promises';
import path from 'node:path';
import type { EvalRun, RoastEval } from '@/evals/agent';
import { JUDGE_VERSIONS, versionAt } from '@/evals/versions';

// Every eval run on this Mac, combined: each roast's most recent grade, grouped by the Judge version that made it
const DIR = path.join(process.cwd(), 'evals', 'results');
const GROUPS: Array<{ id: string; label: string; checks: string[] }> = [
  { id: 'grounded', label: 'Sees the photo', checks: ['G1', 'G2', 'G3'] },
  { id: 'priority', label: 'Right top fix', checks: ['P1'] },
  { id: 'library', label: 'Library + 3 areas', checks: ['C2', 'C3'] },
  { id: 'unique', label: 'Not repetitive', checks: ['R1'] },
  { id: 'intent', label: 'Respects intent', checks: ['I1'] },
  { id: 'tone', label: 'Kind + specific', checks: ['T1'] },
];

export async function versionHistory() {
  let files: string[] = [];
  try { files = (await fs.readdir(DIR)).filter(f => f.startsWith('run-')).sort(); } catch { return null; }
  const latest = new Map<string, RoastEval>(); let runs = 0, spent = 0;
  for (const f of files) {
    try {
      const run = JSON.parse(await fs.readFile(path.join(DIR, f), 'utf8')) as EvalRun; runs++; spent += run.spentInr || 0;
      for (const r of run.results) latest.set(r.id, r); // later runs overwrite earlier grades of the same roast
    } catch { /* skip unreadable */ }
  }
  const rate = (rs: RoastEval[], ids: string[]) => {
    const cs = rs.flatMap(r => r.checks.filter(c => ids.includes(c.id) && c.pass !== null));
    return cs.length ? Math.round((cs.filter(c => c.pass).length / cs.length) * 100) : null;
  };
  const rows = JUDGE_VERSIONS.map(v => {
    const rs = [...latest.values()].filter(r => (r.judge ?? versionAt(r.ts)) === v.id);
    return {
      ...v, roasts: rs.length,
      passRate: rs.length ? Math.round((rs.filter(r => r.pass).length / rs.length) * 100) : null,
      groups: GROUPS.map(g => ({ id: g.id, label: g.label, rate: rate(rs, g.checks) })),
    };
  });
  return { runs, spentInr: Math.round(spent * 100) / 100, groups: GROUPS.map(g => ({ id: g.id, label: g.label })), versions: rows };
}
