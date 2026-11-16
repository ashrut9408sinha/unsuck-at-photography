'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAnalysis } from '@/context/AnalysisContext';

const STATUS_LABELS: Record<string, string> = {
  idle: 'QUEUED',
  extracting: 'NOW…',
  analyzing: 'NOW…',
  done: 'DONE',
  error: 'ERROR',
};

export default function ProcessingPage() {
  const router = useRouter();
  const { images, processingStatus, overallStatus, error } = useAnalysis();
  const hasRedirected = useRef(false);

  useEffect(() => {
    if (images.length === 0 && overallStatus === 'idle') {
      router.replace('/roast/classic');
    }
  }, [images.length, overallStatus, router]);

  // Open results as soon as the first photo is read — the rest (and the summary) fill in
  // while you read it, instead of waiting on the slowest photo plus the pattern pass
  const firstReady = images.length > 0 && processingStatus[images[0].id]?.status === 'done';
  useEffect(() => {
    if ((firstReady || overallStatus === 'done') && !hasRedirected.current) {
      hasRedirected.current = true;
      router.push('/results');
    }
  }, [firstReady, overallStatus, router]);

  const doneCount = Object.values(processingStatus).filter(s => s.status === 'done').length;
  const totalCount = images.length;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const activeImage = images.find(img => {
    const s = processingStatus[img.id]?.status;
    return s === 'extracting' || s === 'analyzing';
  });
  const doneImages = images.filter(img => processingStatus[img.id]?.status === 'done');

  const statusDescription = doneCount === 0
    ? 'Getting started…'
    : doneCount === totalCount
      ? 'All done.'
      : `${doneImages.length} of ${totalCount} read. Checking light, colour and composition.`;

  if (overallStatus === 'error') {
    return (
      <div className="flex flex-col min-h-dvh bg-ink items-center justify-center px-6">
        <div className="text-center space-y-4">
          <p className="font-body font-black text-3xl text-blast uppercase">Something went wrong</p>
          <p className="font-body text-panel/50 text-sm leading-relaxed">{error}</p>
          <button
            onClick={() => router.replace('/roast/classic')}
            className="mt-4 font-body font-black text-lg bg-blast text-ink rounded-full px-8 py-3.5 touch-manipulation active:opacity-80"
          >
            Try again →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col min-h-dvh bg-ink overflow-hidden">
      {/* Vertical orange bar — 20px wide, at left:22px */}
      <div
        className="absolute top-0 left-[22px] w-5 bg-blast pointer-events-none"
        style={{ height: 340 }}
        aria-hidden="true"
      />

      <div className="px-5 py-5 relative">
        {/* Logo */}
        <div className="flex items-center gap-2 mb-48">
          <span className="w-[11px] h-[11px] rounded-full bg-panel shrink-0" aria-hidden="true" />
          <span className="font-display font-bold text-xl text-panel leading-none">unsuck</span>
        </div>

        {/* Percentage */}
        <div
          className="font-body font-black text-panel leading-none tabular-nums"
          style={{ fontSize: 72, letterSpacing: '-0.03em' }}
          aria-live="polite"
          aria-label={`${pct} percent complete`}
        >
          {pct}<span style={{ fontSize: 40 }}>%</span>
        </div>

        {/* Sub-headline */}
        <div
          className="font-body font-black text-panel uppercase mt-4"
          style={{ fontSize: 30, lineHeight: 0.95 }}
        >
          Reading<br />your shots
        </div>

        {/* Description */}
        <p className="font-body text-panel/50 text-sm mt-2.5 leading-relaxed max-w-[240px]">
          {statusDescription}
        </p>

        {/* Photo list */}
        <div className="mt-6">
          {images.map((image) => {
            const state = processingStatus[image.id];
            const status = state?.status ?? 'idle';
            const isDone = status === 'done';
            const isActive = status === 'extracting' || status === 'analyzing';
            const isError = status === 'error';

            return (
              <div
                key={image.id}
                className="flex items-center gap-3.5 py-3.5"
                style={{ borderTop: '2px dotted rgba(233,227,213,0.25)' }}
              >
                {/* Status dot */}
                <span
                  className={`w-3.5 h-3.5 rounded-full shrink-0 transition-colors ${
                    isDone
                      ? 'bg-blast'
                      : isActive
                        ? 'border-2 border-blast bg-transparent'
                        : isError
                          ? 'bg-danger'
                          : 'border-2 border-panel/30 bg-transparent'
                  }`}
                  aria-hidden="true"
                />

                {/* Filename */}
                <p className={`font-body font-black text-base flex-1 truncate ${
                  isActive || isDone ? 'text-panel' : 'text-panel/40'
                }`}>
                  {image.file.name.length > 24
                    ? image.file.name.slice(0, 21) + '...'
                    : image.file.name}
                </p>

                {/* Status label */}
                <p className={`font-body font-black text-xs tracking-widest shrink-0 ${
                  isDone ? 'text-panel/50' : isActive ? 'text-blast' : isError ? 'text-danger' : 'text-panel/30'
                }`}>
                  {STATUS_LABELS[status]}
                </p>
              </div>
            );
          })}
          {/* Bottom border on last row */}
          <div style={{ borderTop: '2px dotted rgba(233,227,213,0.25)' }} />
        </div>

        <p className="font-body text-panel/35 text-xs mt-6">
          15–30 seconds. Hang tight.
        </p>

        {activeImage && (
          <p
            role="status"
            className="sr-only"
          >
            Analyzing {activeImage.file.name}, {doneCount} of {totalCount} complete.
          </p>
        )}
      </div>
    </div>
  );
}
