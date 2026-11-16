'use client';

import React, { createContext, useContext, useReducer, useCallback } from 'react';
import { UploadedImage, ImageAnalysis, PatternReport, ImageProcessingState, Intent, PersonaId } from '@/types';
import { extractExif } from '@/lib/exif';
import { analyzeColors, resizeImageToBase64 } from '@/lib/colorAnalysis';
import { saveSession, getLatestSession, ProgressComparison, compareWithPrevious } from '@/lib/storage';
import { Session } from '@/types';

interface AnalysisState {
  images: UploadedImage[];
  analyses: ImageAnalysis[];
  patternReport: PatternReport | null;
  processingStatus: ImageProcessingState;
  overallStatus: 'idle' | 'processing' | 'done' | 'error';
  error: string | null;
  previousSession: Session | null;
  progressComparison: ProgressComparison | null;
  currentChapter: number;
  sessionId: string;
  persona: PersonaId;
  intent: Intent | null;
}

type Action =
  | { type: 'ADD_IMAGE'; image: UploadedImage }
  | { type: 'REMOVE_IMAGE'; id: string }
  | { type: 'SET_IMAGE_METADATA'; imageId: string; exif: UploadedImage['exif']; colors: UploadedImage['colors'] }
  | { type: 'SET_IMAGE_STATUS'; imageId: string; status: ImageProcessingState[string] }
  | { type: 'SET_OVERALL_STATUS'; status: AnalysisState['overallStatus'] }
  | { type: 'ADD_ANALYSIS'; analysis: ImageAnalysis }
  | { type: 'SET_PATTERN_REPORT'; report: PatternReport }
  | { type: 'SET_ERROR'; error: string }
  | { type: 'SET_CHAPTER'; chapter: number }
  | { type: 'SET_PREVIOUS_SESSION'; session: Session | null }
  | { type: 'SET_PROGRESS'; comparison: ProgressComparison }
  | { type: 'SET_PERSONA'; persona: PersonaId }
  | { type: 'SET_INTENT'; intent: Intent | null }
  | { type: 'RESET' };

const getInitialState = (): AnalysisState => ({
  images: [],
  analyses: [],
  patternReport: null,
  processingStatus: {},
  overallStatus: 'idle',
  error: null,
  previousSession: null,
  progressComparison: null,
  currentChapter: 0,
  sessionId: crypto.randomUUID(),
  persona: 'friend',
  intent: null,
});

function reducer(state: AnalysisState, action: Action): AnalysisState {
  switch (action.type) {
    case 'ADD_IMAGE':
      if (state.images.length >= 5) return state;
      return { ...state, images: [...state.images, action.image] };
    case 'REMOVE_IMAGE':
      return { ...state, images: state.images.filter(img => img.id !== action.id) };
    case 'SET_IMAGE_METADATA':
      return {
        ...state,
        images: state.images.map(img =>
          img.id === action.imageId ? { ...img, exif: action.exif, colors: action.colors } : img
        ),
      };
    case 'SET_IMAGE_STATUS':
      return {
        ...state,
        processingStatus: { ...state.processingStatus, [action.imageId]: action.status },
      };
    case 'SET_OVERALL_STATUS':
      return { ...state, overallStatus: action.status };
    case 'ADD_ANALYSIS':
      return { ...state, analyses: [...state.analyses, action.analysis] };
    case 'SET_PATTERN_REPORT':
      return { ...state, patternReport: action.report };
    case 'SET_ERROR':
      return { ...state, error: action.error, overallStatus: 'error' };
    case 'SET_CHAPTER':
      return { ...state, currentChapter: action.chapter };
    case 'SET_PREVIOUS_SESSION':
      return { ...state, previousSession: action.session };
    case 'SET_PROGRESS':
      return { ...state, progressComparison: action.comparison };
    case 'SET_PERSONA':
      return { ...state, persona: action.persona };
    case 'SET_INTENT':
      return { ...state, intent: action.intent };
    case 'RESET':
      return getInitialState();
    default:
      return state;
  }
}

interface AnalysisContextValue extends AnalysisState {
  addImage: (file: File) => void;
  removeImage: (id: string) => void;
  startAnalysis: () => Promise<void>;
  setChapter: (chapter: number) => void;
  setPersona: (persona: PersonaId) => void;
  setIntent: (intent: Intent | null) => void;
  reset: () => void;
}

const AnalysisContext = createContext<AnalysisContextValue | null>(null);

export function AnalysisProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, getInitialState());

  const addImage = useCallback((file: File) => {
    const id = crypto.randomUUID();
    const previewUrl = URL.createObjectURL(file);
    dispatch({ type: 'ADD_IMAGE', image: { id, file, previewUrl } });
  }, []);

  const removeImage = useCallback(
    (id: string) => {
      const image = state.images.find(img => img.id === id);
      if (image) URL.revokeObjectURL(image.previewUrl);
      dispatch({ type: 'REMOVE_IMAGE', id });
    },
    [state.images]
  );

  const startAnalysis = useCallback(async () => {
    if (state.images.length === 0) return;

    dispatch({ type: 'SET_OVERALL_STATUS', status: 'processing' });

    // Read before this session is saved, so this is the profile as it was
    const previousSession = getLatestSession();
    dispatch({ type: 'SET_PREVIOUS_SESSION', session: previousSession });

    const analysisPromises = state.images.map(async (image) => {
      try {
        dispatch({ type: 'SET_IMAGE_STATUS', imageId: image.id, status: { status: 'extracting' } });

        const [exif, colors, base64] = await Promise.all([
          extractExif(image.file),
          analyzeColors(image.file),
          resizeImageToBase64(image.file, 1024),
        ]);

        dispatch({ type: 'SET_IMAGE_METADATA', imageId: image.id, exif, colors });
        dispatch({ type: 'SET_IMAGE_STATUS', imageId: image.id, status: { status: 'analyzing' } });

        const response = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: state.sessionId,
            imageId: image.id,
            fileName: image.file.name,
            base64,
            exif,
            colors,
            persona: state.persona,
            intent: state.intent ?? undefined,
          }),
        });

        if (!response.ok) throw new Error(`Failed to analyze ${image.file.name}`);

        const analysis: ImageAnalysis = await response.json();
        analysis.imageId = image.id;

        dispatch({ type: 'ADD_ANALYSIS', analysis });
        dispatch({ type: 'SET_IMAGE_STATUS', imageId: image.id, status: { status: 'done' } });
        return analysis;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        dispatch({ type: 'SET_IMAGE_STATUS', imageId: image.id, status: { status: 'error', error: msg } });
        return null;
      }
    });

    const results = await Promise.all(analysisPromises);
    const validAnalyses = results.filter((a): a is ImageAnalysis => a !== null);

    if (validAnalyses.length === 0) {
      dispatch({ type: 'SET_ERROR', error: 'All image analyses failed. Check your API key and try again.' });
      return;
    }

    try {
      const patternsResponse = await fetch('/api/patterns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: state.sessionId, analyses: validAnalyses }),
      });

      if (!patternsResponse.ok) throw new Error('Pattern analysis failed');

      const patternReport: PatternReport = await patternsResponse.json();
      dispatch({ type: 'SET_PATTERN_REPORT', report: patternReport });

      saveSession(patternReport);

      if (previousSession) {
        const comparison = compareWithPrevious(patternReport, previousSession);
        dispatch({ type: 'SET_PROGRESS', comparison });
      }
    } catch {
      const avg = validAnalyses.reduce((a, v) => a + v.overallScore, 0) / validAnalyses.length;
      const fallback: PatternReport = {
        recurringIssues: ['Pattern analysis unavailable — check your connection'],
        recurringStrengths: ['You uploaded photos! That counts.'],
        styleTendencies: [],
        scores: { composition: avg, exposure: avg, color: avg, sharpness: avg, creativity: avg },
        top3DrillItems: ['Keep shooting and uploading', 'Try different lighting', 'Experiment with angles'],
      };
      dispatch({ type: 'SET_PATTERN_REPORT', report: fallback });
    }

    dispatch({ type: 'SET_OVERALL_STATUS', status: 'done' });
  }, [state.images, state.persona, state.intent, state.sessionId]);

  const setChapter = useCallback((chapter: number) => {
    dispatch({ type: 'SET_CHAPTER', chapter });
  }, []);

  const setPersona = useCallback((persona: PersonaId) => {
    dispatch({ type: 'SET_PERSONA', persona });
  }, []);

  const setIntent = useCallback((intent: Intent | null) => {
    dispatch({ type: 'SET_INTENT', intent });
  }, []);

  const reset = useCallback(() => {
    state.images.forEach(img => URL.revokeObjectURL(img.previewUrl));
    dispatch({ type: 'RESET' });
  }, [state.images]);

  return (
    <AnalysisContext.Provider
      value={{ ...state, addImage, removeImage, startAnalysis, setChapter, setPersona, setIntent, reset }}
    >
      {children}
    </AnalysisContext.Provider>
  );
}

export function useAnalysis() {
  const ctx = useContext(AnalysisContext);
  if (!ctx) throw new Error('useAnalysis must be used within AnalysisProvider');
  return ctx;
}
