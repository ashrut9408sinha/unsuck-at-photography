'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAnalysis } from '@/context/AnalysisContext';
import ChapterNav from '@/components/comic/ChapterNav';
import ImageWithGrid from '@/components/analysis/ImageWithGrid';
import MetadataRow from '@/components/analysis/MetadataRow';
import PatternSummary from '@/components/summary/PatternSummary';
import { generateShareCard } from '@/lib/shareCard';
import { PERSONAS } from '@/lib/personas';
import { BattleMetric } from '@/types';
import { resizeImageToBase64 } from '@/lib/colorAnalysis';

function FixCard({ index, observation, fix }: { index: number; observation: string; fix: string }) {
  const num = String(index + 1).padStart(2, '0');
  return (
    <div className="flex gap-3.5 items-baseline py-3 border-b border-ink/10 last:border-0">
      <span
        className="font-body font-black text-blast shrink-0 w-8 leading-none"
        style={{ fontSize: 28, lineHeight: 0.8 }}
      >
        {num}
      </span>
      <div className="flex-1 space-y-0.5">
        <p className="font-body text-xs text-ink/55 leading-snug">{observation}</p>
        <p className="font-body font-black text-sm text-ink leading-snug">{fix}</p>
      </div>
    </div>
  );
}

function ChapterView() {
  const { images, analyses, currentChapter, setChapter, overallStatus, persona } = useAnalysis();
  const [moreFixesOpen, setMoreFixesOpen] = useState(false);
  const [moreDetailOpen, setMoreDetailOpen] = useState(false);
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
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="text-center space-y-2">
          <p className="font-body font-black text-2xl text-ink uppercase">Still thinking…</p>
          <p className="font-body text-sm text-ink/50">This shot is still being analyzed</p>
        </div>
      </div>
    );
  }

  const allDone = overallStatus === 'done';
  const maxScore = allDone && analyses.length > 1
    ? Math.max(...analyses.map(a => a.overallScore))
    : null;
  const isPersonalBest = maxScore !== null && analysis.overallScore === maxScore;

  const [firstFix, ...restFixes] = analysis.improvements;

  const personaLabel = PERSONAS[persona]?.label ?? 'Friend';

  return (
    <div
      className="flex-1 overflow-y-auto bg-panel"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="pb-4">
        {/* Photo with decorative circles */}
        <div className="relative mx-5 mt-3">
          {/* Orange decorative circle — top-right */}
          <div
            className="absolute -top-3.5 right-6 w-9 h-9 rounded-full bg-blast z-10 pointer-events-none"
            aria-hidden="true"
          />
          {/* Bone+border decorative circle — bottom-left */}
          <div
            className="absolute bottom-10 -left-3 w-7 h-7 rounded-full bg-panel border-2 border-ink z-10 pointer-events-none"
            aria-hidden="true"
          />
          <ImageWithGrid
            src={image.previewUrl}
            alt={`Photo ${currentChapter + 1}`}
            ruleOfThirds={analysis.composition.ruleOfThirds}
          />
        </div>

        <div className="px-5 pt-5 space-y-0">
          {/* Score + best session */}
          <div
            className="flex items-end justify-between pb-3.5"
            style={{ borderBottom: '2px dotted rgba(22,19,15,0.35)' }}
          >
            <div>
              <p className="font-body font-black text-[10px] tracking-widest text-ink/45 uppercase mb-1">SCORE</p>
              <div
                className="font-body font-black text-ink leading-none tabular-nums"
                style={{ fontSize: 66, letterSpacing: '-0.03em', lineHeight: 0.78 }}
              >
                {analysis.overallScore.toFixed(1)}
              </div>
            </div>
            {isPersonalBest && (
              <div className="text-right pb-1.5">
                <div className="w-3.5 h-3.5 rounded-full bg-blast ml-auto mb-1" aria-hidden="true" />
                <p className="font-body font-black text-[11px] text-blast tracking-wider leading-tight uppercase">
                  BEST THIS<br />SESSION
                </p>
              </div>
            )}
          </div>

          {/* Roast — "● PHOTO FRIEND" header + Zilla Slab body */}
          <div
            className="py-4"
            style={{ borderBottom: '2px dotted rgba(22,19,15,0.35)' }}
          >
            <p className="font-body font-black text-[10px] tracking-widest text-blast uppercase mb-2">
              ● {personaLabel.toUpperCase()}
            </p>
            <p className="font-display font-bold text-[18px] text-ink leading-snug" style={{ fontWeight: 500 }}>
              {analysis.roastLine}
            </p>
          </div>

          {/* Fixes section */}
          <div className="pt-4">
            <p className="font-body font-black text-lg text-ink uppercase mb-3">
              {analysis.improvements.length === 1
                ? 'One fix'
                : analysis.improvements.length === 2
                  ? 'Two fixes'
                  : 'Three fixes'}
            </p>

            {firstFix && (
              <FixCard index={0} observation={firstFix.observation} fix={firstFix.fix} />
            )}

            {restFixes.length > 0 && (
              <>
                <button
                  onClick={() => setMoreFixesOpen(v => !v)}
                  className="flex items-center gap-2 font-body text-xs text-ink/40 hover:text-ink/60 mt-2 touch-manipulation transition-colors"
                  aria-expanded={moreFixesOpen}
                >
                  <span>{moreFixesOpen ? '−' : '+'}</span>
                  <span>{restFixes.length} more fix{restFixes.length !== 1 ? 'es' : ''}</span>
                </button>
                {moreFixesOpen && restFixes.map((f, i) => (
                  <FixCard key={i + 1} index={i + 1} observation={f.observation} fix={f.fix} />
                ))}
              </>
            )}
          </div>

          {/* Camera numerals — always visible */}
          {exif && exif.hasExif && (
            <div
              className="flex justify-between pt-4 mt-2"
              style={{ borderTop: '2px dotted rgba(22,19,15,0.35)' }}
            >
              {exif.iso && (
                <div>
                  <div className="font-body font-black text-ink leading-tight" style={{ fontSize: 26, lineHeight: 0.9 }}>
                    {exif.iso}
                  </div>
                  <div className="font-body font-black text-[9px] tracking-widest text-ink/45 uppercase mt-1">ISO</div>
                </div>
              )}
              {exif.shutterSpeed && (
                <div>
                  <div className="font-body font-black text-ink leading-tight" style={{ fontSize: 26, lineHeight: 0.9 }}>
                    {exif.shutterSpeed}
                  </div>
                  <div className="font-body font-black text-[9px] tracking-widest text-ink/45 uppercase mt-1">SPEED</div>
                </div>
              )}
              {exif.aperture && (
                <div>
                  <div className="font-body font-black text-ink leading-tight" style={{ fontSize: 26, lineHeight: 0.9 }}>
                    {exif.aperture}
                  </div>
                  <div className="font-body font-black text-[9px] tracking-widest text-ink/45 uppercase mt-1">f-STOP</div>
                </div>
              )}
            </div>
          )}

          {/* More detail toggle */}
          <div style={{ borderTop: '2px dotted rgba(22,19,15,0.35)' }} className="mt-4 pt-4">
            <button
              onClick={() => setMoreDetailOpen(v => !v)}
              className="flex items-center gap-2 font-body text-sm text-ink/40 hover:text-ink/60 touch-manipulation transition-colors"
              aria-expanded={moreDetailOpen}
            >
              <span>{moreDetailOpen ? '−' : '+'}</span>
              <span>Light &amp; colour</span>
            </button>
          </div>

          {moreDetailOpen && (
            <div className="space-y-0 pt-3">
              {/* Light — gradient bar + label */}
              <div className="pb-5" style={{ borderBottom: '2px dotted rgba(22,19,15,0.35)' }}>
                <div className="flex justify-between items-center mb-2.5">
                  <span className="font-body font-black text-[13px] uppercase text-ink tracking-wide">Light</span>
                  <span className="font-body font-black text-xs text-blast">
                    {analysis.exposure.label === 'good'
                      ? 'looks good'
                      : analysis.exposure.label === 'underexposed'
                        ? 'a touch dark'
                        : analysis.exposure.label === 'overexposed'
                          ? 'blown out'
                          : 'hard to tell'}
                  </span>
                </div>
                {/* Gradient bar — exact design spec */}
                <div
                  className="relative h-2 rounded-full"
                  style={{ background: 'linear-gradient(to right,#26314a,#8a93a3,#e7e2d6,#fff)', overflow: 'visible' }}
                >
                  <div
                    className="absolute -top-1 w-4 h-4 rounded-full bg-blast border-2 border-ink"
                    style={{
                      left: `calc(${
                        analysis.exposure.label === 'underexposed' ? 16
                          : analysis.exposure.label === 'good' ? 50
                          : analysis.exposure.label === 'overexposed' ? 84
                          : 50
                      }% - 8px)`
                    }}
                    aria-hidden="true"
                  />
                </div>
                {analysis.exposure.assessment && (
                  <p className="font-body text-xs text-ink/50 mt-3 leading-snug">{analysis.exposure.assessment}</p>
                )}
              </div>

              {/* Colour — circle swatches + mood */}
              {colors && (
                <div className="py-5" style={{ borderBottom: '2px dotted rgba(22,19,15,0.35)' }}>
                  <div className="flex justify-between items-center mb-2.5">
                    <span className="font-body font-black text-[13px] uppercase text-ink tracking-wide">Colour</span>
                    <span className="font-body text-xs italic text-ink/55">{analysis.color.mood}</span>
                  </div>
                  <div className="flex gap-2">
                    {colors.dominant.map((hex, i) => (
                      <div
                        key={i}
                        className="w-[34px] h-[34px] rounded-full shrink-0"
                        style={{ backgroundColor: hex }}
                        aria-label={hex}
                      />
                    ))}
                  </div>
                  {analysis.color.harmonyAssessment && (
                    <p className="font-body text-xs text-ink/50 mt-2 leading-snug">{analysis.color.harmonyAssessment}</p>
                  )}
                </div>
              )}

              {/* Camera metadata */}
              <div className="pt-5">
                <MetadataRow exif={exif ?? { hasExif: false }} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ResultsPage() {
  const router = useRouter();
  const { analyses, patternReport, overallStatus, currentChapter, setChapter, images, progressComparison, reset, persona } = useAnalysis();
  const [sharing, setSharing] = useState(false);
  const [challengeOpen, setChallengeOpen] = useState(false);
  const [creatingBattle, setCreatingBattle] = useState(false);

  useEffect(() => {
    if (overallStatus === 'idle' && analyses.length === 0) {
      router.replace('/roast/classic');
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
        personaLabel: PERSONAS[persona].label,
      });
      if ('share' in navigator && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'My photographer stats' });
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
  }, [analysis, image, sharing, persona]);

  const handleStartOver = () => {
    reset();
    router.replace('/roast/classic');
  };

  const handleChallenge = async (metric: BattleMetric) => {
    if (!image || creatingBattle) return;
    setCreatingBattle(true);
    setChallengeOpen(false);
    try {
      const base64 = await resizeImageToBase64(image.file, 768);
      const res = await fetch('/api/battle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create', base64, metric, persona, sessionId: crypto.randomUUID() }),
      });
      const data = await res.json();
      if (data.id) router.push(`/battle/${data.id}?owner=true`);
    } catch (err) {
      console.error('[challenge]', err);
    }
    setCreatingBattle(false);
  };

  return (
    <div className="flex flex-col min-h-dvh bg-panel">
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
          <div className="px-5 pb-6">
            <PatternSummary report={patternReport} progress={progressComparison} />
          </div>
        ) : (
          <ChapterView key={currentChapter} />
        )}
      </div>

      {/* Sticky bottom CTAs */}
      <div className="border-t border-ink/10 bg-panel px-5 pt-3 pb-5 space-y-2.5">
        {isSummary ? (
          <button
            onClick={handleStartOver}
            className="w-full font-body font-black text-base uppercase bg-ink text-panel rounded-full py-4 touch-manipulation active:opacity-80 focus-visible:outline focus-visible:outline-4 focus-visible:outline-ink focus-visible:outline-offset-2"
          >
            Upload more shots
          </button>
        ) : (
          <>
            {/* Challenge a friend */}
            {analysis && (
              <button
                onClick={() => setChallengeOpen(true)}
                disabled={creatingBattle}
                className="w-full font-body font-black text-sm uppercase text-ink bg-blast rounded-full py-3.5 disabled:opacity-40 touch-manipulation active:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blast focus-visible:outline-offset-2"
              >
                {creatingBattle ? 'Setting up…' : 'Challenge a friend →'}
              </button>
            )}
            {/* Share — outline */}
            <button
              onClick={handleSharePhoto}
              disabled={sharing || !analysis}
              aria-disabled={sharing || !analysis}
              className="w-full font-body font-black text-sm uppercase text-ink bg-transparent border border-ink/35 rounded-full py-3.5 disabled:opacity-40 touch-manipulation active:bg-ink/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-offset-2"
            >
              {sharing ? 'Generating…' : 'Share my stats'}
            </button>
            {/* See stats — filled dark */}
            {isLastPhoto && patternReport && (
              <button
                onClick={() => setChapter(-1)}
                className="w-full font-body font-black text-base uppercase text-panel bg-ink rounded-full py-4 touch-manipulation active:opacity-80 focus-visible:outline focus-visible:outline-4 focus-visible:outline-ink focus-visible:outline-offset-2"
              >
                See your stats →
              </button>
            )}
          </>
        )}
      </div>

      {/* Metric picker bottom sheet */}
      {challengeOpen && (
        <div
          className="fixed inset-0 bg-ink/30 z-50 flex flex-col justify-end"
          onClick={() => setChallengeOpen(false)}
        >
          <div
            className="bg-panel px-5 pt-5 pb-8 rounded-t-3xl shadow-xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <p className="font-body font-black text-[10px] tracking-widest text-ink/40 uppercase">Pick your battlefield</p>
              <button
                onClick={() => setChallengeOpen(false)}
                className="w-6 h-6 rounded-full border border-ink/20 flex items-center justify-center font-body text-ink/40 text-xs touch-manipulation"
              >
                ✕
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['composition', 'vibe', 'creativity', 'roast', 'goofy'] as BattleMetric[]).map(m => (
                <button
                  key={m}
                  onClick={() => handleChallenge(m)}
                  disabled={creatingBattle}
                  className="py-4 rounded-2xl border-2 border-ink/20 font-body font-black text-sm text-ink uppercase tracking-wide touch-manipulation active:bg-ink/5 disabled:opacity-40"
                >
                  {m === 'composition' ? 'Composition' : m === 'vibe' ? 'Vibe' : m === 'creativity' ? 'Creativity' : m === 'roast' ? 'Roast' : 'Goofiness'}
                </button>
              ))}
            </div>
            {creatingBattle && (
              <p className="font-body text-xs text-ink/40 text-center mt-3 animate-pulse">Setting up battle…</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
