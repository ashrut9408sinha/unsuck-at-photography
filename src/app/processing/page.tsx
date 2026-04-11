'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAnalysis } from '@/context/AnalysisContext';
import ComicPanel from '@/components/comic/ComicPanel';
import ActionBurst from '@/components/comic/ActionBurst';

const STATUS_LABELS: Record<string, string> = {
  idle: 'Waiting...',
  extracting: 'Reading camera data...',
  analyzing: 'AI roasting your photo...',
  done: 'Done! ✓',
  error: 'Something went wrong',
};

const ACTION_WORDS = ['ZAP!', 'POW!', 'CLICK!', 'SNAP!', 'WHIRR!'];

export default function ProcessingPage() {
  const router = useRouter();
  const { images, processingStatus, overallStatus, error } = useAnalysis();
  const hasRedirected = useRef(false);

  // Redirect if no images (direct navigation)
  useEffect(() => {
    if (images.length === 0 && overallStatus === 'idle') {
      router.replace('/');
    }
  }, [images.length, overallStatus, router]);

  // Auto-navigate when done
  useEffect(() => {
    if (overallStatus === 'done' && !hasRedirected.current) {
      hasRedirected.current = true;
      router.push('/results');
    }
  }, [overallStatus, router]);

  const doneCount = Object.values(processingStatus).filter(s => s.status === 'done').length;
  const totalCount = images.length;

  if (overallStatus === 'error') {
    return (
      <div className="flex flex-col min-h-dvh px-4 py-6 items-center justify-center">
        <ComicPanel variant="red" className="text-center w-full">
          <ActionBurst word="OOPS!" color="yellow" className="mb-3" />
          <p className="font-body text-white mt-2">{error}</p>
          <button
            onClick={() => router.replace('/')}
            className="mt-4 font-display text-lg bg-white text-danger border-2 border-white px-6 py-2 touch-manipulation"
          >
            TRY AGAIN
          </button>
        </ComicPanel>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-dvh px-4 py-6">
      {/* Header */}
      <div className="text-center mb-6">
        <ActionBurst word="ANALYZING!" size="md" color="yellow" className="mb-3" />
        <h1 className="font-display text-3xl text-ink leading-tight">
          ROASTING YOUR SHOTS...
        </h1>
        <p className="font-body text-sm text-ink/60 mt-1" aria-live="polite">
          {doneCount} of {totalCount} done
        </p>
      </div>

      {/* Progress bar */}
      <div
        className="border-3 border-ink h-4 mb-6 bg-panel overflow-hidden"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={totalCount}
        aria-valuenow={doneCount}
        aria-label={`Analyzing photos: ${doneCount} of ${totalCount} done`}
      >
        <div
          className="h-full bg-blast transition-all duration-500"
          style={{ width: totalCount > 0 ? `${(doneCount / totalCount) * 100}%` : '5%' }}
        />
      </div>

      {/* Per-image panels */}
      <div className="space-y-3 flex-1">
        {images.map((image, i) => {
          const state = processingStatus[image.id];
          const status = state?.status ?? 'idle';
          const isDone = status === 'done';
          const isActive = status === 'extracting' || status === 'analyzing';
          const isError = status === 'error';

          return (
            <ComicPanel
              key={image.id}
              variant={isDone ? 'green' : isError ? 'red' : 'default'}
              className="flex items-center gap-3"
            >
              {/* Number */}
              <div className={`
                font-display text-xl w-10 h-10 flex items-center justify-center shrink-0
                border-2 border-ink
                ${isDone ? 'bg-blast' : isActive ? 'bg-mid text-white' : 'bg-panel'}
              `}>
                {isDone ? '✓' : isActive ? '...' : i + 1}
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <p className="font-display text-sm text-ink truncate">
                  {image.file.name.length > 25
                    ? image.file.name.slice(0, 22) + '...'
                    : image.file.name}
                </p>
                <p className={`font-body text-xs mt-0.5 ${
                  isDone ? 'text-good' : isError ? 'text-danger' : isActive ? 'text-mid' : 'text-ink/50'
                }`}>
                  {STATUS_LABELS[status]}
                </p>
              </div>

              {/* Action word */}
              {isActive && (
                <ActionBurst
                  word={ACTION_WORDS[i % ACTION_WORDS.length]}
                  size="sm"
                  color={status === 'analyzing' ? 'red' : 'yellow'}
                  className="shrink-0 text-sm"
                />
              )}
            </ComicPanel>
          );
        })}
      </div>

      {/* Bottom status */}
      <div className="mt-6 text-center">
        <p className="font-body text-xs text-ink/40">
          This takes 15–30 seconds. Hang tight.
        </p>
      </div>
    </div>
  );
}
