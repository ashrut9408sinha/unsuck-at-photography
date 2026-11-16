import type { RoastDeep } from '@/lib/claude';
import type { BattleMetric, BattleVerdict } from '@/types';

// ONE judging for everything: both photos are scored by the shared scorer (lib/photoScore), and the winner
// follows from those scores. The judge model only explains it. Goofiness is the one round no criterion measures,
// so the judge still decides that one.
const by: Partial<Record<BattleMetric, (d: RoastDeep) => number>> = {
  composition: d => d.criteria?.composition ?? d.score,
  vibe: d => d.criteria ? 0.5 * d.criteria.moment + 0.25 * d.criteria.light + 0.25 * d.criteria.color : d.score,
  creativity: d => d.criteria?.creativity ?? d.score,
  roast: d => -d.score, // "roast-worthiness": the more spectacularly flawed photo wins
};

export function decideWinner(metric: BattleMetric | 'overall', a: RoastDeep, b: RoastDeep): 'A' | 'B' | null {
  if (metric === 'goofy') return null;
  const f = metric === 'overall' ? (d: RoastDeep) => d.score : by[metric];
  if (!f) return null;
  const [x, y] = [f(a), f(b)];
  if (x !== y) return x > y ? 'A' : 'B';
  if (a.score !== b.score) return metric === 'roast' ? (a.score < b.score ? 'A' : 'B') : (a.score > b.score ? 'A' : 'B');
  return null; // a true tie: the judge breaks it
}

// The breakdown and the stats pentagon use the shared scorer's criteria (light = what the pentagon calls exposure)
export function microFrom(a: RoastDeep, b: RoastDeep): BattleVerdict['microScores'] | null {
  if (!a.criteria || !b.criteria) return null;
  const p = (k: 'composition' | 'light' | 'color' | 'sharpness' | 'creativity') => [a.criteria![k], b.criteria![k]] as [number, number];
  return { composition: p('composition'), exposure: p('light'), color: p('color'), sharpness: p('sharpness'), creativity: p('creativity') };
}

// The round's own score, shown big on the verdict (the higher one always wins the round). Null for goofiness.
export function roundScore(metric: BattleMetric, overall: number, c?: Record<string, number>): number | null {
  const r1 = (x: number) => Math.round(x * 10) / 10;
  switch (metric) {
    case 'composition': return c ? c.composition : null;
    case 'vibe': return c ? r1(0.5 * c.moment + 0.25 * c.light + 0.25 * c.color) : null;
    case 'creativity': return c ? c.creativity : null;
    case 'roast': return r1(10 - overall + 1); // more flaws = higher roast-worthiness
    default: return null;
  }
}
export const ROUND_LABEL: Record<BattleMetric, string> = { composition: 'Composition', vibe: 'Vibe', creativity: 'Creativity', roast: 'Roast-worthiness', goofy: 'Goofiness' };
