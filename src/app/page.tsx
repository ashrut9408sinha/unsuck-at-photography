'use client';

import { useRouter } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { useAnalysis } from '@/context/AnalysisContext';
import DropZone from '@/components/upload/DropZone';
import ThumbnailStrip from '@/components/upload/ThumbnailStrip';
import ActionBurst from '@/components/comic/ActionBurst';
import { getSessions } from '@/lib/storage';

const subscribeSessions = () => () => {};
const getSessionsSnapshot = () => getSessions().length > 0;
const getSessionsServerSnapshot = () => false;

export default function UploadPage() {
  const router = useRouter();
  const { images, startAnalysis, reset, overallStatus } = useAnalysis();
  const hasHistory = useSyncExternalStore(subscribeSessions, getSessionsSnapshot, getSessionsServerSnapshot);

  const handleAnalyze = () => {
    if (images.length === 0) return;
    startAnalysis();
    router.push('/processing');
  };

  return (
    <div className="flex flex-col min-h-dvh px-4 py-6">
      {/* Header */}
      <div className="text-center mb-6">
        <ActionBurst word="📸 SNAP!" size="sm" color="yellow" className="mb-3" aria-hidden />

        <h1 className="font-display text-5xl text-ink leading-tight mb-1">
          UNSUCK AT<br />PHOTOGRAPHY
        </h1>
        <p className="font-body text-sm text-ink/70 mt-2">
          Upload up to 5 photos. We&apos;ll tell you what&apos;s wrong.<br />
          No jargon. No mercy. Lots of love.
        </p>
      </div>

      {/* Upload zone */}
      <div className="flex-1 space-y-4">
        <DropZone />
        <ThumbnailStrip />

        {images.length > 0 && (
          <div className="space-y-2">
            <button
              onClick={handleAnalyze}
              disabled={overallStatus === 'processing'}
              aria-disabled={overallStatus === 'processing'}
              className="
                w-full font-display text-3xl text-ink
                bg-blast border-3 border-ink shadow-panel-lg
                py-4 px-6
                active:translate-y-1 active:shadow-panel
                disabled:opacity-50 disabled:cursor-not-allowed
                focus-visible:outline focus-visible:outline-4 focus-visible:outline-ink focus-visible:outline-offset-2
                touch-manipulation
              "
            >
              UNSUCK ME →
            </button>

            {images.length < 5 && (
              <p className="text-center font-body text-xs text-ink/50">
                You can add {5 - images.length} more photo{5 - images.length !== 1 ? 's' : ''}, or just go for it
              </p>
            )}

            <button
              onClick={reset}
              className="w-full font-body text-sm text-ink/60 underline py-1 touch-manipulation focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-offset-2"
            >
              Start over
            </button>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="mt-8 text-center">
        {hasHistory && (
          <p className="font-body text-xs text-ink/50 mb-2">
            ↩ Previous sessions saved — upload new shots to see your progress
          </p>
        )}
        <p className="font-body text-xs text-ink/30">
          Your photos are never stored on our servers.
        </p>
      </div>
    </div>
  );
}
