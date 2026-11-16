import { Session, PatternReport, SkillScores, MatchMode, BattleVerdict } from '@/types';

export function formatTimestamp(ts: number): string {
  return new Date(ts).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

const STORAGE_KEY = 'unsuck_sessions';
const MAX_SESSIONS = 50;

// How far one round moves the profile. A roast is several photos, so it counts for more.
const ROAST_WEIGHT = 0.5;
const MATCH_WEIGHT = 0.3;

export function getSessions(): Session[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

// Stable string snapshot for useSyncExternalStore (parsed arrays are new on every read)
export function getSessionsRaw(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeSessions(sessions: Session[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions.slice(0, MAX_SESSIONS)));
  } catch {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions.slice(0, 1)));
    } catch { /* ignore */ }
  }
}

export function blendScores(prev: SkillScores | null, next: SkillScores, weight: number): SkillScores {
  if (!prev) return { ...next };
  const out = { ...next };
  for (const k of Object.keys(next) as (keyof SkillScores)[]) {
    const p = typeof prev[k] === 'number' ? prev[k] : next[k];
    out[k] = Math.round((p * (1 - weight) + next[k] * weight) * 10) / 10;
  }
  return out;
}

export interface Round {
  id: string;
  kind: 'roast' | MatchMode;
  scores: SkillScores;
  issues?: string[];
  strengths?: string[];
  homework?: string[];
}

export interface RoundResult {
  sessions: Session[];
  before: Session | null;
  after: Session;
}

// Pure: folds one round into the profile history (newest first). Re-recording a round id
// returns the stored result unchanged, so reloads and re-polls never double-count.
export function appendRound(sessions: Session[], round: Round, now: number): RoundResult {
  const existing = sessions.findIndex(s => s.id === round.id);
  if (existing !== -1) {
    return { sessions, before: sessions[existing + 1] ?? null, after: sessions[existing] };
  }

  const latest = sessions[0] ?? null;
  const weight = round.kind === 'roast' ? ROAST_WEIGHT : MATCH_WEIGHT;
  const homework = [...(round.homework ?? []), ...(latest?.homework ?? [])]
    .filter((h, i, all) => h && all.indexOf(h) === i)
    .slice(0, 3);

  const after: Session = {
    id: round.id,
    timestamp: now,
    kind: round.kind,
    scores: blendScores(latest?.scores ?? null, round.scores, weight),
    issues: round.issues ?? latest?.issues ?? [],
    strengths: round.strengths ?? latest?.strengths ?? [],
    homework,
  };

  return { sessions: [after, ...sessions], before: latest, after };
}

const SKILLS: (keyof SkillScores)[] = ['composition', 'exposure', 'color', 'sharpness', 'creativity'];

export function scoresForSlot(verdict: BattleVerdict, slot: 'A' | 'B'): SkillScores {
  const i = slot === 'A' ? 0 : 1;
  return Object.fromEntries(SKILLS.map(k => [k, verdict.microScores[k]?.[i] ?? 5])) as SkillScores;
}

export function recordRound(round: Round): RoundResult {
  const result = appendRound(getSessions(), round, Date.now());
  if (result.sessions[0] === result.after) writeSessions(result.sessions);
  return result;
}

export function saveSession(patternReport: PatternReport): Session {
  return recordRound({
    id: crypto.randomUUID(),
    kind: 'roast',
    scores: patternReport.scores,
    issues: patternReport.recurringIssues,
    strengths: patternReport.recurringStrengths,
    homework: patternReport.top3DrillItems,
  }).after;
}

// The profile as it stands, before the round about to start
export function getLatestSession(): Session | null {
  return getSessions()[0] ?? null;
}

export interface ProgressComparison {
  previousTimestamp: number;
  scoreDeltas: Record<string, number>;
  resolvedIssues: string[];
  persistentIssues: string[];
  improved: boolean;
  trend: 'up' | 'flat' | 'down';
}

export function compareWithPrevious(
  current: PatternReport,
  previous: Session
): ProgressComparison {
  const scoreDeltas: Record<string, number> = {};
  const keys = Object.keys(current.scores) as (keyof typeof current.scores)[];

  let totalDelta = 0;
  for (const key of keys) {
    const delta = current.scores[key] - previous.scores[key];
    scoreDeltas[key] = Math.round(delta * 10) / 10;
    totalDelta += delta;
  }

  const resolvedIssues = previous.issues.filter(
    issue => !current.recurringIssues.some(ci => ci.toLowerCase().includes(issue.toLowerCase().slice(0, 20)))
  );

  const persistentIssues = current.recurringIssues.filter(
    issue => previous.issues.some(pi => pi.toLowerCase().includes(issue.toLowerCase().slice(0, 20)))
  );

  const rounded = Math.round(totalDelta * 10) / 10;
  const trend: ProgressComparison['trend'] = rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'flat';

  return {
    previousTimestamp: previous.timestamp,
    scoreDeltas,
    resolvedIssues,
    persistentIssues,
    improved: trend === 'up',
    trend,
  };
}
