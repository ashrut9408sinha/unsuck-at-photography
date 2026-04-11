import { Session, PatternReport } from '@/types';

export function formatTimestamp(ts: number): string {
  return new Date(ts).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

const STORAGE_KEY = 'unsuck_sessions';
const MAX_SESSIONS = 10;

export function getSessions(): Session[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveSession(patternReport: PatternReport): Session {
  const session: Session = {
    id: crypto.randomUUID(),
    timestamp: Date.now(),
    scores: patternReport.scores,
    issues: patternReport.recurringIssues,
    strengths: patternReport.recurringStrengths,
  };

  const sessions = getSessions();
  sessions.unshift(session);
  const trimmed = sessions.slice(0, MAX_SESSIONS);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([session]));
    } catch { /* ignore */ }
  }

  return session;
}

export function getPreviousSession(): Session | null {
  const sessions = getSessions();
  // sessions[0] is the most recent (current), sessions[1] is the one before
  return sessions.length > 1 ? sessions[1] : null;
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
