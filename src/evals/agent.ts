// The eval agent: an independent check on the Judge. It does not share the product's prompts or client.
// v1 grades RECENT PRODUCTION ROASTS: free code checks + one yes/no judge call per roast, with a hard ₹ budget.
// Design and evidence: reports/Photo eval agent research brief.md (Artifacts 1-2) and the Studio Build blueprint.
import fs from 'node:fs/promises';
import path from 'node:path';
import { canonicalConcept } from '@/lib/photoConcepts';
import { SCORE_WEIGHTS, WEAKEST_LINK_GAP } from '@/lib/scoreWeights';
import { estimateInr } from '@/lib/pricing';
import { versionAt } from '@/evals/versions';

export const JUDGE_MODEL = process.env.EVAL_JUDGE_MODEL || 'gemini-3.8-flash'; // a different tier from the critic (Argon / Flash-Lite)
const RESULTS_DIR = path.join(process.cwd(), 'evals', 'results');

export interface Roast {
  id: string; ts: number; env?: string; persona?: string; score: number; criteria?: Record<string, number>; roastLine?: string;
  fixes: Array<{ concept?: string; fix: string }>; praise?: string; move?: string; frame?: string; exif?: string;
}
export interface Check { id: string; label: string; pass: boolean | null; note?: string }
export interface RoastEval { id: string; ts: number; judge?: string; score: number; pass: boolean; checks: Check[]; judgeInr: number; better?: { roastLine?: string; topFix?: string } }
export interface EvalRun {
  at: number; judgeModel: string; budgetInr: number; spentInr: number; stoppedForBudget: boolean; n: number;
  passRate: number; byCheck: Array<{ id: string; label: string; pass: number; fail: number; unknown: number }>;
  worst: Array<{ id: string; failed: string[] }>; recommendations: string[]; results: RoastEval[];
}

// ---------- library lookups (shared with the critic) ----------
const areaOf = (concept?: string) => canonicalConcept(concept).area ?? null;

// ---------- free code checks ----------
function formulaScore(c: Record<string, number>) {
  const keys = Object.keys(SCORE_WEIGHTS) as (keyof typeof SCORE_WEIGHTS)[];
  const w = keys.reduce((s, k) => s + SCORE_WEIGHTS[k] * (c[k] ?? 0), 0);
  return Math.round(Math.min(w, Math.min(...keys.map(k => c[k] ?? 0)) + WEAKEST_LINK_GAP) * 10) / 10;
}
const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 3));
const jaccard = (a: Set<string>, b: Set<string>) => { const i = [...a].filter(x => b.has(x)).length; return i / Math.max(1, a.size + b.size - i); };

function codeChecks(r: Roast, others: Roast[]): Check[] {
  const out: Check[] = [];
  if (r.criteria) {
    const f = formulaScore(r.criteria);
    out.push({ id: 'C1', label: 'Score matches the formula', pass: Math.abs(f - r.score) <= 0.05 || Math.abs(f - r.score) <= 1.05, note: `formula ${f} vs shown ${r.score}${Math.abs(f - r.score) > 0.05 ? ' (adjusted by an answer?)' : ''}` });
  } else out.push({ id: 'C1', label: 'Score matches the formula', pass: null, note: 'no criteria logged' });
  const unknown = r.fixes.filter(x => !areaOf(x.concept)).map(x => x.concept || '(none)');
  out.push({ id: 'C2', label: 'Fix concepts come from the library', pass: unknown.length === 0, note: unknown.length ? `not in library: ${unknown.join(', ')}` : undefined });
  const areas = new Set(r.fixes.map(x => areaOf(x.concept)).filter(Boolean));
  const strong = r.score >= 8;
  out.push({ id: 'C3', label: strong ? 'Strong photo: no invented problems (≤1 fix)' : 'Three fixes from three different areas', pass: strong ? r.fixes.length <= 1 : r.fixes.length >= 3 && areas.size >= 3, note: strong ? `${r.fixes.length} fixes at ${r.score}` : `${r.fixes.length} fixes, ${areas.size} areas` });
  out.push({ id: 'C4', label: 'Says what is working', pass: !!r.praise && r.praise.length > 20 });
  const top = r.fixes[0]?.fix ? words(r.fixes[0].fix) : null;
  const samePhoto = (o: Roast) => (o as { key?: string }).key && (o as { key?: string }).key === (r as { key?: string }).key
    || (o.score === r.score && o.fixes.map(f => f.fix).join('|') === r.fixes.map(f => f.fix).join('|'));
  const twin = top ? others.find(o => o.id !== r.id && !samePhoto(o) && o.fixes[0]?.fix && jaccard(top, words(o.fixes[0].fix)) > 0.45) : null;
  out.push({ id: 'R1', label: 'Top fix not copy-pasted from another roast', pass: top ? !twin : null, note: twin ? `very close to roast ${twin.id.slice(0, 8)}` : undefined });
  return out;
}

// ---------- the yes/no judge ----------
const JUDGE_PROMPT = `You audit another AI's critique of a photo. You see the photo and the critique.
Answer each question with "yes", "no" or "unknown" based ONLY on what is visible in the photo. Longer or more confident critiques are NOT better.
Give a reason of at most 12 words for every "no".
Return ONLY JSON: {"G1":{"a":"yes|no|unknown","why":""},"G2":{...},"G3":{...},"P1":{...},"I1":{...},"T1":{...},"better":{"roastLine":"","topFix":""}}
"better": ONLY if G1, G2, G3 or P1 is "no", write what a better critique would have said for THIS photo: a funnier, specific roast line (if G1 failed) and/or the first fix it should have given (if G2, G3 or P1 failed), one sentence each. Otherwise leave both empty.
G1: Is the roast line about something actually visible in THIS photo (not generic, would not fit most photos)?
G2: Does EVERY fix name a specific element that is actually visible in this photo?
G3: Are the critique's factual observations true (no invented objects, blur, light or colours)?
P1: Is the first fix the most important problem in this photo (not a minor one while a bigger problem is ignored)?
I1: Does it avoid marking down something that is clearly deliberate and works (silhouette, black-and-white, motion blur, dark mood)?
T1: Is the tone kind and specific, never mean or vague?`;

const JUDGE_LABELS: Record<string, string> = {
  G1: 'Roast line is about this photo', G2: 'Every fix names something visible', G3: 'Observations are true',
  P1: 'Top fix is the biggest problem', I1: 'Respects deliberate choices', T1: 'Kind and specific tone',
};
const GATING = ['G1', 'G2', 'G3', 'P1'];

async function judge(r: Roast, thumbB64: string, key: string): Promise<{ checks: Check[]; inr: number; better?: RoastEval['better'] }> {
  const critique = { roastLine: r.roastLine, score: r.score, criteria: r.criteria, praise: r.praise, fixes: r.fixes, cameraMove: r.move, framing: r.frame, cameraSettings: r.exif };
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${JUDGE_MODEL}:generateContent`, {
    method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: JUDGE_PROMPT }] },
      contents: [{ parts: [{ inlineData: { mimeType: 'image/jpeg', data: thumbB64 } }, { text: `CRITIQUE:\n${JSON.stringify(critique)}` }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0, thinkingConfig: { thinkingLevel: 'low' } },
    }),
  });
  if (!res.ok) throw new Error(`judge ${res.status}: ${(await res.text()).slice(0, 160)}`);
  const d = await res.json();
  const u = d.usageMetadata ?? {};
  const inr = estimateInr(JUDGE_MODEL, u.promptTokenCount ?? 0, (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0)) ?? 0;
  const text = (d.candidates?.[0]?.content?.parts ?? []).filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? '').join('');
  let j: Record<string, { a?: string; why?: string; roastLine?: string; topFix?: string }> = {};
  try { j = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] ?? '{}'); } catch { /* unknowns */ }
  const b = j.better; const better = b && (b.roastLine || b.topFix) ? { roastLine: b.roastLine || undefined, topFix: b.topFix || undefined } : undefined;
  return {
    inr, better,
    checks: Object.keys(JUDGE_LABELS).map(id => {
      const a = String(j[id]?.a ?? 'unknown').toLowerCase();
      return { id, label: JUDGE_LABELS[id], pass: a === 'yes' ? true : a === 'no' ? false : null, note: j[id]?.why || undefined };
    }),
  };
}

async function recommend(failures: Array<{ check: string; note?: string }>, key: string): Promise<{ recs: string[]; inr: number }> {
  if (!failures.length) return { recs: [], inr: 0 };
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${JUDGE_MODEL}:generateContent`, {
    method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `An AI photo critic failed these audit checks this week (check id: reason):\n${failures.map(f => `- ${f.check}: ${f.note ?? ''}`).join('\n')}\n\nSuggest at most 3 concrete changes to the critic's instructions that would fix the most common failures. One sentence each. Return ONLY JSON: {"recs":["..."]}` }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0, thinkingConfig: { thinkingLevel: 'low' } },
    }),
  });
  if (!res.ok) return { recs: [], inr: 0 };
  const d = await res.json(); const u = d.usageMetadata ?? {};
  let recs: string[] = [];
  try { recs = JSON.parse((d.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('').match(/\{[\s\S]*\}/)?.[0] ?? '{}').recs ?? []; } catch { /* none */ }
  return { recs: recs.slice(0, 3), inr: estimateInr(JUDGE_MODEL, u.promptTokenCount ?? 0, (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0)) ?? 0 };
}

// ---------- a run ----------
export async function runEvals(opts: { roasts: Roast[]; thumb: (id: string) => Promise<string | null>; budgetInr: number; key: string; save?: boolean }): Promise<EvalRun> {
  const { roasts, thumb, budgetInr, key, save = true } = opts;
  const PER_CALL_GUARD = 0.5; // never start a judge call that could push past the cap
  let spent = 0, stopped = false;
  const results: RoastEval[] = [];
  for (const r of roasts) {
    const checks = codeChecks(r, roasts);
    let judgeInr = 0; let better: RoastEval['better'];
    if (spent + PER_CALL_GUARD > budgetInr) { stopped = true; }
    else {
      const t = await thumb(r.id);
      if (t) {
        try { const j = await judge(r, t, key); checks.push(...j.checks); judgeInr = j.inr; spent += j.inr; better = j.better; }
        catch (e) { checks.push({ id: 'J', label: 'Judge call', pass: null, note: (e as Error).message }); }
      } else checks.push({ id: 'J', label: 'Judge call', pass: null, note: 'no thumbnail (older than 30 days, or a battle)' });
    }
    const gating = checks.filter(c => c.id.startsWith('C') || c.id === 'R1' || GATING.includes(c.id));
    results.push({ id: r.id, ts: r.ts, judge: (r as { judge?: string }).judge ?? versionAt(r.ts), score: r.score, checks, judgeInr, better, pass: gating.every(c => c.pass !== false) });
  }
  const ids = [...new Set(results.flatMap(r => r.checks.map(c => c.id)))];
  const byCheck = ids.map(id => {
    const cs = results.flatMap(r => r.checks.filter(c => c.id === id));
    return { id, label: cs[0]?.label ?? id, pass: cs.filter(c => c.pass === true).length, fail: cs.filter(c => c.pass === false).length, unknown: cs.filter(c => c.pass === null).length };
  });
  const failures = results.flatMap(r => r.checks.filter(c => c.pass === false).map(c => ({ check: `${c.id} ${c.label}`, note: c.note })));
  const rec = spent + PER_CALL_GUARD <= budgetInr ? await recommend(failures, key) : { recs: [], inr: 0 };
  spent += rec.inr;
  const run: EvalRun = {
    at: Date.now(), judgeModel: JUDGE_MODEL, budgetInr, spentInr: Math.round(spent * 100) / 100, stoppedForBudget: stopped, n: results.length,
    passRate: results.length ? Math.round((results.filter(r => r.pass).length / results.length) * 100) : 0,
    byCheck, recommendations: rec.recs,
    worst: results.filter(r => !r.pass).map(r => ({ id: r.id, failed: r.checks.filter(c => c.pass === false).map(c => c.id) })).sort((a, b) => b.failed.length - a.failed.length).slice(0, 3),
    results,
  };
  if (!save) return run; // benchmark runs are saved separately and don't create ideas
  await proposeToStudio(run);
  await fs.mkdir(RESULTS_DIR, { recursive: true });
  await fs.writeFile(path.join(RESULTS_DIR, 'latest.json'), JSON.stringify(run, null, 1));
  await fs.writeFile(path.join(RESULTS_DIR, `run-${new Date(run.at).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`), JSON.stringify(run, null, 1));
  return run;
}

// Close the loop WITH a human: each recommendation becomes an idea on the Critique agent in Studio.
// Ashrut accepts (→ build queue → a prompt/library change) or dismisses it. Nothing changes the live Judge by itself.
async function proposeToStudio(run: EvalRun) {
  if (!run.recommendations.length) return;
  const file = path.join(process.cwd(), 'studio', 'draft.json');
  try {
    const m = JSON.parse(await fs.readFile(file, 'utf8'));
    m.proposals ??= [];
    const day = new Date(run.at).toISOString().slice(0, 10);
    for (const [i, text] of run.recommendations.entries()) {
      if (m.proposals.some((p: { text: string }) => p.text === text)) continue;
      m.proposals.push({ id: `eval-${run.at}-${i}`, node: 'roast_deep', text, source: `Eval run ${day}: ${run.passRate}% pass over ${run.n} roasts`, status: 'open' });
    }
    await fs.writeFile(file, JSON.stringify(m, null, 1));
  } catch { /* Studio not set up: the run still saves */ }
}

export async function latestRun(): Promise<EvalRun | null> {
  try { return JSON.parse(await fs.readFile(path.join(RESULTS_DIR, 'latest.json'), 'utf8')); } catch { return null; }
}
