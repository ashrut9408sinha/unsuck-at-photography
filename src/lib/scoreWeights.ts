// The roast score formula's weights, shared by the server (lib/claude.ts) and the card's breakdown.
export const SCORE_WEIGHTS = { moment: 0.30, composition: 0.25, light: 0.15, color: 0.10, sharpness: 0.10, creativity: 0.10 } as const;
export const WEAKEST_LINK_GAP = 3.5;
export type CriteriaScores = Record<keyof typeof SCORE_WEIGHTS, number>;

// The raw formula: weighted criteria, capped at WEAKEST_LINK_GAP above the worst one. Unrounded.
export function rawFormula(c: CriteriaScores): number {
  const keys = Object.keys(SCORE_WEIGHTS) as (keyof CriteriaScores)[];
  const weighted = keys.reduce((sum, k) => sum + SCORE_WEIGHTS[k] * c[k], 0);
  return Math.min(weighted, Math.min(...keys.map(k => c[k])) + WEAKEST_LINK_GAP);
}

// ── Score lift (Dec 2026) ─────────────────────────────────────────────────────
// The critic is calibrated hard (most phone photos 4-5), which reads as harsh, and really good photos landed at 8.3-8.7.
// The lift is gentler everywhere and most generous at the top: raw 8.3-8.7 shows as ~9.5. It is monotonic, so the
// ranking of photos never changes, and 10 still needs a raw ~10. Applied only when the score is SHOWN on the roast
// card; the stored critique (cache, battles, evals, archive) keeps the raw score.
const LIFT: Array<[number, number]> = [[1, 1], [3, 3.2], [4, 4.4], [5, 5.6], [6, 6.8], [7, 8.0], [8, 9.2], [8.5, 9.6], [9, 9.8], [10, 10]];
export function liftScore(raw: number): number {
  if (raw <= LIFT[0][0]) return raw;
  for (let i = 1; i < LIFT.length; i++) {
    const [x1, y1] = LIFT[i]; const [x0, y0] = LIFT[i - 1];
    if (raw <= x1) return y0 + ((raw - x0) / (x1 - x0)) * (y1 - y0);
  }
  return 10;
}

// Everyone gets the lift (11 Dec 2026). An A/B test is parked for later (see README "Ideas for later"): set
// SCORE_LIFT_TEST = true to split devices for good by a hash of their anonymous id ('lift' vs 'base' raw scores);
// /api/roast already logs each device's arm with its first score.
export const SCORE_LIFT_TEST = false;
export type ScoreArm = 'lift' | 'base';
export function scoreArm(deviceId: string | null | undefined): ScoreArm {
  if (!SCORE_LIFT_TEST || !deviceId) return 'lift';
  let h = 0; for (let i = 0; i < deviceId.length; i++) h = (h * 31 + deviceId.charCodeAt(i)) >>> 0;
  return h % 2 === 0 ? 'lift' : 'base';
}
export const shownScore = (raw: number, arm: ScoreArm) => Math.round((arm === 'lift' ? liftScore(raw) : raw) * 10) / 10;

// Battle and compare scores go through the same lift as the roast card, so one photo reads the same number
// everywhere. Battles store raw scores; this runs when they are SENT, so old battles show on the same scale too.
export function shownPair<T extends { A?: number; B?: number } | null | undefined>(s: T): T {
  if (!s) return s;
  const lift = (v?: number) => (typeof v === 'number' ? shownScore(v, 'lift') : v);
  return { ...s, A: lift(s.A), B: lift(s.B) };
}

// ── Path to a higher score ────────────────────────────────────────────────────
// Which criterion each fix works on: by the concept's library area, with the EDITING concepts mapped one by one.
const AREA_CRITERION: Record<string, keyof CriteriaScores> = {
  'COMPOSITION': 'composition', 'LIGHT': 'light', 'EXPOSURE & SETTINGS': 'light', 'COLOUR & TONE': 'color',
  'FOCUS & SHARPNESS': 'sharpness', 'MOMENT & STORY': 'moment', 'PERSPECTIVE': 'creativity',
};
const CONCEPT_CRITERION: Record<string, keyof CriteriaScores> = {
  'Crop': 'composition', 'Straighten and perspective': 'composition', 'Selective edits': 'light', 'Restraint': 'color',
};
export function criterionFor(fix: { concept?: string; area?: string }): keyof CriteriaScores | null {
  return (fix.concept && CONCEPT_CRITERION[fix.concept]) || (fix.area && AREA_CRITERION[fix.area]) || null;
}

// Doing a fix well lifts its criterion by about FIX_STEP points. The projection runs the real formula (and the
// device's lift), so it is honest: a fix on a low-weight criterion, or one held back by the weakest link, shows a small gain.
export const FIX_STEP = 2;
export function projectFix(c: CriteriaScores, k: keyof CriteriaScores, arm: ScoreArm): { now: number; next: number } {
  const now = shownScore(rawFormula(c), arm);
  const next = shownScore(rawFormula({ ...c, [k]: Math.min(10, c[k] + FIX_STEP) }), arm);
  return { now, next };
}
