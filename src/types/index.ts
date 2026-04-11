export interface ExifData {
  iso?: number;
  shutterSpeed?: string;
  shutterSpeedRaw?: number;
  aperture?: number;
  focalLength?: number;
  camera?: string;
  lens?: string;
  hasExif: boolean;
}

export interface ColorInfo {
  dominant: string[];
  harmony: 'analogous' | 'complementary' | 'triadic' | 'monochromatic' | 'mixed';
  saturation: number;
  highlightRatio: number;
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
  improvements: string[];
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
  scores: PatternReport['scores'];
  issues: string[];
  strengths: string[];
  analyses: ImageAnalysis[];
  patternReport: PatternReport;
}
