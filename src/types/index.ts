export interface ExifData {
  iso?: number;
  shutterSpeed?: string;
  shutterSpeedRaw?: number;
  aperture?: number;
  focalLength?: number;
  camera?: string;
  lens?: string;
  // Local time the photo was taken, e.g. "18:42", so the Judge can talk about the light
  takenAt?: string;
  hasExif: boolean;
}

export interface BrightnessZone {
  zone: string;
  label: 'dark' | 'medium' | 'bright' | 'blown';
}

export interface ColorInfo {
  dominant: string[];
  harmony: 'analogous' | 'complementary' | 'triadic' | 'monochromatic' | 'mixed';
  saturation: number;
  highlightRatio: number;
  brightnessZones: BrightnessZone[];
}

export interface UploadedImage {
  id: string;
  file: File;
  previewUrl: string;
  exif?: ExifData;
  colors?: ColorInfo;
  base64?: string;
}

export interface ImageAnalysis {
  imageId: string;
  fileName: string;
  photoDescription?: string;
  composition: {
    score: number;
    ruleOfThirds: boolean;
    strengths: string[];
    issues: string[];
  };
  exposure: {
    assessment: string;
    label: 'underexposed' | 'good' | 'overexposed' | 'unknown';
    tips: string[];
  };
  color: {
    harmonyAssessment: string;
    mood: string;
    tips: string[];
  };
  improvements: Array<{ observation: string; fix: string }>;
  roastLine: string;
  overallScore: number;
}

export interface PatternReport {
  recurringIssues: string[];
  recurringStrengths: string[];
  styleTendencies: string[];
  scores: {
    composition: number;
    exposure: number;
    color: number;
    sharpness: number;
    creativity: number;
  };
  top3DrillItems: string[];
}

export type ProcessingStatus = 'idle' | 'extracting' | 'analyzing' | 'done' | 'error';

export interface ImageProcessingState {
  [imageId: string]: {
    status: ProcessingStatus;
    error?: string;
  };
}

export interface Session {
  id: string;
  timestamp: number;
  // Missing on sessions saved before v3 — treat as 'roast'
  kind?: 'roast' | MatchMode;
  // Blended skill profile after this round
  scores: PatternReport['scores'];
  issues: string[];
  strengths: string[];
  homework?: string[];
}

export type PersonaId = 'friend' | 'editor';

export interface TriageQuestion {
  text: string;
  options: string[];
}

export interface TriageResult {
  questions: TriageQuestion[];
}

export interface IntentAnswer {
  question: string;
  answer: string;
}

export interface Intent {
  answers: IntentAnswer[];
}

export type BattleMetric = 'composition' | 'vibe' | 'creativity' | 'roast' | 'goofy';

export interface BattleState {
  id: string;
  photoAUrl: string;
  photoABase64: string;
  photoASessionId: string;
  // Shown to the other player and in the verdict — trimmed and capped server-side
  ownerName?: string;
  opponentName?: string;
  photoBUrl?: string;
  photoBBase64?: string;
  photoBSessionId?: string;
  metric: BattleMetric;
  persona: PersonaId;
  verdictJson?: string;
  createdAt: number;
  resolvedAt?: number;
  // Each photo's overall score from the one shared scorer (filled in just after the verdict)
  scores?: { A?: number; B?: number };
  criteria?: { A?: Record<string, number>; B?: Record<string, number> };
}

export type MatchMode = 'battle' | 'compare';

export type SkillScores = PatternReport['scores'];

export interface BattleVerdict {
  winner: 'A' | 'B';
  verdict: string;
  roastA: string;
  roastB: string;
  // One concrete next-time fix per photo — feeds that player's homework
  fixA: string;
  fixB: string;
  // Absolute quality per skill, [A, B] — same five skills as the stats pentagon
  microScores: Record<keyof SkillScores, [number, number]>;
}
