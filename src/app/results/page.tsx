'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAnalysis } from '@/context/AnalysisContext';
import ComicPanel from '@/components/comic/ComicPanel';
import ChapterNav from '@/components/comic/ChapterNav';
import SpeechBubble from '@/components/comic/SpeechBubble';
import ImageWithGrid from '@/components/analysis/ImageWithGrid';
import MetadataRow from '@/components/analysis/MetadataRow';
import ExposureBar from '@/components/analysis/ExposureBar';
import ColorPalette from '@/components/analysis/ColorPalette';
import ImprovementSteps from '@/components/analysis/ImprovementSteps';
import PatternSummary from '@/components/summary/PatternSummary';
import ActionBurst from '@/components/comic/ActionBurst';
import { scoreColor } from '@/lib/utils';
import { extractExif } from '@/lib/exif';
import { analyzeColors } from '@/lib/colorAnalysis';
import { ExifData, ColorInfo } from '@/types';
import { useState, useCallback } from 'react';

function useImageMeta(previewUrl: string, file: File) {
  const [exif, setExif] = useState<ExifData | null>(null);
  const [colors, setColors] = useState<ColorInfo | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    Promise.all([extractExif(file), analyzeColors(file)]).then(([e, c]) => {
      setExif(e);
      setColors(c);
    });
  }, [file]);

  return { exif, colors };
}

function ChapterView() {
  const { images, analyses, currentChapter, setChapter } = useAnalysis();
  const image = images[currentChapter];
  const analysis = analyses.find(a => a.imageId === image?.id);
  const { exif, colors } = useImageMeta(image?.previewUrl ?? '', image?.file ?? new File([], ''));

  const touchStartX = useRef(0);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 60) {
      if (diff > 0 && currentChapter < images.length - 1) setChapter(currentChapter + 1);
      else if (diff < 0 && currentChapter > 0) setChapter(currentChapter - 1);
    }
  }, [currentChapter, images.length, setChapter]);

  if (!image) return null;

  if (!analysis) {
    return (
      <div className="flex-1 flex items-center justify-center p-4">
        <ComicPanel variant="yellow" className="text-center">
          <p className="font-display text-2xl text-ink">STILL THINKING...</p>
          <p className="font-body text-sm text-ink/70 mt-1">This shot is still being analyzed</p>
        </ComicPanel>
      </div>
    );
  }

  return (
    <div
      className="flex-1 overflow-y-auto"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="px-4 py-4 space-y-4 pb-8">
        {/* Overall score burst */}
        <div className="flex items-center justify-between">
          <ActionBurst
            word={`SHOT ${currentChapter + 1}`}
            size="sm"
            color="yellow"
          />
          <div className="flex items-center gap-2">
            <span className="font-body text-sm text-ink/60">Score:</span>
            <span className={`font-display text-3xl ${scoreColor(analysis.overallScore)}`}>
              {analysis.overallScore.toFixed(1)}
            </span>
          </div>
        </div>

        {/* Panel 1: Image + grid */}
        <ComicPanel noPadding>
          <ImageWithGrid
            src={image.previewUrl}
            alt={`Photo ${currentChapter + 1}`}
            ruleOfThirds={analysis.composition.ruleOfThirds}
          />
        </ComicPanel>

        {/* Panel 2: Metadata */}
        <ComicPanel>
          <MetadataRow exif={exif ?? { hasExif: false }} />
        </ComicPanel>

        {/* Panel 3: Exposure */}
        <ComicPanel>
          <ExposureBar
            label={analysis.exposure.label}
            assessment={analysis.exposure.assessment}
            tips={analysis.exposure.tips}
          />
        </ComicPanel>

        {/* Panel 4: Colors */}
        {colors && (
          <ComicPanel>
            <ColorPalette
              colors={colors}
              harmonyAssessment={analysis.color.harmonyAssessment}
              mood={analysis.color.mood}
              tips={analysis.color.tips}
            />
          </ComicPanel>
        )}

        {/* Panel 5: AI roast speech bubble */}
        <div className="pt-2 pb-4">
          <SpeechBubble text={analysis.roastLine} />
        </div>

        {/* Panel 6: Improvements */}
        <ComicPanel>
          <ImprovementSteps
            steps={analysis.improvements}
            compositionStrengths={analysis.composition.strengths}
            compositionIssues={analysis.composition.issues}
          />
        </ComicPanel>
      </div>
    </div>
  );
}

export default function ResultsPage() {
  const router = useRouter();
  const { analyses, patternReport, overallStatus, currentChapter, setChapter, images, progressComparison, reset } = useAnalysis();

  // Redirect if no data
  useEffect(() => {
    if (overallStatus === 'idle' && analyses.length === 0) {
      router.replace('/');
    }
  }, [overallStatus, analyses.length, router]);

  const isSummary = currentChapter === -1;

  const handleShare = async () => {
    if (!('share' in navigator)) return;
    try {
      await navigator.share({
        title: 'My Photography Analysis — Unsuck at Photography',
        text: patternReport
          ? `I scored ${(Object.values(patternReport.scores).reduce((a, b) => a + b, 0) / 5).toFixed(1)}/10. Check out unsuck-at-photography.vercel.app`
          : 'Check out my photography analysis!',
      });
    } catch { /* user cancelled */ }
  };

  const handleStartOver = () => {
    reset();
    router.replace('/');
  };

  return (
    <div className="flex flex-col min-h-dvh">
      {/* Nav */}
      {analyses.length > 0 && (
        <ChapterNav
          current={currentChapter}
          total={images.length}
          onPrev={() => setChapter(Math.max(0, currentChapter - 1))}
          onNext={() => setChapter(Math.min(images.length - 1, currentChapter + 1))}
          onSummary={() => setChapter(-1)}
        />
      )}

      {/* Content */}
      {isSummary && patternReport ? (
        <div className="flex-1 overflow-y-auto px-4 py-4">
          <PatternSummary report={patternReport} progress={progressComparison} />

          <div className="space-y-3 mt-4">
            {'share' in navigator && (
              <button
                onClick={handleShare}
                className="w-full font-display text-xl bg-blue text-white border-3 border-ink shadow-panel py-3 touch-manipulation"
              >
                SHARE MY RESULTS ↗
              </button>
            )}
            <button
              onClick={handleStartOver}
              className="w-full font-display text-xl bg-blast text-ink border-3 border-ink shadow-panel py-3 touch-manipulation"
            >
              UPLOAD MORE SHOTS
            </button>
          </div>
        </div>
      ) : (
        <ChapterView />
      )}

      {/* Summary CTA if viewing last chapter */}
      {!isSummary && currentChapter === images.length - 1 && patternReport && (
        <div className="px-4 pb-4 bg-halftone/50 border-t-3 border-ink">
          <button
            onClick={() => setChapter(-1)}
            className="w-full font-display text-xl bg-danger text-white border-3 border-ink shadow-panel py-3 mt-3 touch-manipulation"
          >
            SEE YOUR PHOTOGRAPHY DNA →
          </button>
        </div>
      )}
    </div>
  );
}
