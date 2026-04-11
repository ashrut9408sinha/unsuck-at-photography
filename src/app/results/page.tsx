'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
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
import { generateShareCard } from '@/lib/shareCard';

function ChapterView() {
  const { images, analyses, currentChapter, setChapter, overallStatus } = useAnalysis();
  const image = images[currentChapter];
  const analysis = analyses.find(a => a.imageId === image?.id);
  const exif = image?.exif ?? null;
  const colors = image?.colors ?? null;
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

  const allDone = overallStatus === 'done';
  const maxScore = allDone && analyses.length > 1
    ? Math.max(...analyses.map(a => a.overallScore))
    : null;
  const isPersonalBest = maxScore !== null && analysis.overallScore === maxScore;

  return (
    <div
      className="flex-1 overflow-y-auto"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="px-4 py-4 space-y-4 pb-4">
        {/* Score header */}
        <div className="flex items-center justify-between">
          <ActionBurst word={`SHOT ${currentChapter + 1}`} size="sm" color="yellow" />
          <div className="flex items-center gap-2">
            <span className="font-body text-sm text-ink/50">Score:</span>
            <span className={`font-display text-3xl ${scoreColor(analysis.overallScore)}`}>
              {analysis.overallScore.toFixed(1)}
            </span>
          </div>
        </div>

        {/* Personal best banner */}
        {isPersonalBest && (
          <div className="border-3 border-blast bg-blast/10 px-4 py-2 flex items-center gap-3">
            <span className="font-display text-blast text-lg" aria-hidden="true">★</span>
            <div>
              <p className="font-display text-blast text-base leading-tight">THIS IS YOUR PERSONAL BEST</p>
              <p className="font-body text-xs text-ink/50">Highest scoring shot from this session</p>
            </div>
          </div>
        )}

        {/* Image */}
        <ComicPanel noPadding>
          <ImageWithGrid
            src={image.previewUrl}
            alt={`Photo ${currentChapter + 1}`}
            ruleOfThirds={analysis.composition.ruleOfThirds}
          />
        </ComicPanel>

        {/* Roast */}
        <div className="pb-2">
          <SpeechBubble text={analysis.roastLine} />
          {analysis.photoDescription && (
            <p className="font-body text-xs text-ink/40 mt-4 px-1 leading-relaxed italic">
              {analysis.photoDescription}
            </p>
          )}
        </div>

        {/* Improvements */}
        <ComicPanel>
          <ImprovementSteps
            steps={analysis.improvements}
            compositionStrengths={analysis.composition.strengths}
            compositionIssues={analysis.composition.issues}
          />
        </ComicPanel>

        {/* Camera details */}
        <div className="space-y-3 pt-1">
          <p className="font-display text-xs text-ink/40 tracking-wider">CAMERA DETAILS</p>
          <ComicPanel>
            <MetadataRow exif={exif ?? { hasExif: false }} />
          </ComicPanel>
          <ComicPanel>
            <ExposureBar
              label={analysis.exposure.label}
              assessment={analysis.exposure.assessment}
              tips={analysis.exposure.tips}
              exif={exif ?? { hasExif: false }}
            />
          </ComicPanel>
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
        </div>
      </div>
    </div>
  );
}

export default function ResultsPage() {
  const router = useRouter();
  const { analyses, patternReport, overallStatus, currentChapter, setChapter, images, progressComparison, reset } = useAnalysis();
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (overallStatus === 'idle' && analyses.length === 0) {
      router.replace('/');
    }
  }, [overallStatus, analyses.length, router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'BUTTON'].includes(e.target.tagName)) return;
      if (e.key === 'ArrowRight' && currentChapter < images.length - 1) setChapter(currentChapter + 1);
      else if (e.key === 'ArrowLeft' && currentChapter > 0) setChapter(currentChapter - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentChapter, images.length, setChapter]);

  const isSummary = currentChapter === -1;
  const isLastPhoto = !isSummary && currentChapter === images.length - 1;

  const image = !isSummary ? images[currentChapter] : null;
  const analysis = image ? analyses.find(a => a.imageId === image.id) : null;

  const handleSharePhoto = useCallback(async () => {
    if (!analysis || !image || sharing) return;
    setSharing(true);
    try {
      const file = await generateShareCard(image.previewUrl, {
        roastLine: analysis.roastLine,
        overallScore: analysis.overallScore,
        compositionScore: analysis.composition.score,
        exposureLabel: analysis.exposure.label,
        colorMood: analysis.color.mood,
        improvements: analysis.improvements,
      });
      if ('share' in navigator && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'My photographer stats 📸' });
      } else {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'photographer-stats.png';
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch { /* cancelled */ }
    setSharing(false);
  }, [analysis, image, sharing]);

  const handleStartOver = () => {
    reset();
    router.replace('/');
  };

  return (
    <div className="flex flex-col min-h-dvh">
      {analyses.length > 0 && (
        <ChapterNav
          current={currentChapter}
          total={images.length}
          onPrev={() => setChapter(Math.max(0, currentChapter - 1))}
          onNext={() => setChapter(Math.min(images.length - 1, currentChapter + 1))}
          onSummary={() => setChapter(-1)}
          patternReady={!!patternReport}
        />
      )}

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto min-h-0">
        {isSummary && patternReport ? (
          <div className="px-4 py-4 pb-4">
            <PatternSummary report={patternReport} progress={progressComparison} />
          </div>
        ) : (
          <ChapterView />
        )}
      </div>

      {/* ── Sticky bottom CTAs ── */}
      <div className="border-t-3 border-ink bg-halftone px-4 pt-3 pb-4 space-y-2">
        {isSummary ? (
          <button
            onClick={handleStartOver}
            className="w-full font-display text-xl bg-blast text-ink border-3 border-ink shadow-panel py-3 touch-manipulation active:translate-y-px active:shadow-none focus-visible:outline focus-visible:outline-4 focus-visible:outline-ink focus-visible:outline-offset-2"
          >
            UPLOAD MORE SHOTS
          </button>
        ) : (
          <>
            <button
              onClick={handleSharePhoto}
              disabled={sharing || !analysis}
              aria-disabled={sharing || !analysis}
              className="w-full font-display text-xl bg-blast text-ink border-3 border-ink shadow-panel py-3 disabled:opacity-40 touch-manipulation active:translate-y-px active:shadow-none focus-visible:outline focus-visible:outline-4 focus-visible:outline-ink focus-visible:outline-offset-2"
            >
              {sharing ? 'GENERATING…' : (<><span aria-hidden="true">📤 </span>SHARE MY PHOTOGRAPHER STATS</>)}
            </button>
            {isLastPhoto && patternReport && (
              <button
                onClick={() => setChapter(-1)}
                className="w-full font-display text-lg bg-danger text-white border-3 border-danger shadow-panel py-4 touch-manipulation active:translate-y-px active:shadow-none font-bold focus-visible:outline focus-visible:outline-4 focus-visible:outline-white focus-visible:outline-offset-2"
              >
                <span aria-hidden="true">★ </span>CHECK YOUR PHOTOGRAPHER STATS
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
