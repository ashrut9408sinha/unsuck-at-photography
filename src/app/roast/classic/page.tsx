'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useAnalysis } from '@/context/AnalysisContext';
import DropZone from '@/components/upload/DropZone';
import ThumbnailStrip from '@/components/upload/ThumbnailStrip';
import IntentModal from '@/components/upload/IntentModal';
import FTUEIntro from '@/components/intro/FTUEIntro';
import { getSessions } from '@/lib/storage';
import { resizeImageToBase64 } from '@/lib/colorAnalysis';
import { Intent, PersonaId, TriageQuestion } from '@/types';
import { PERSONAS } from '@/lib/personas';
import { cn } from '@/lib/utils';
import Barcode from '@/components/upload/Barcode';

const FTUE_KEY = 'unsuck_ftue_seen';
const FTUE_MAX_SHOWS = 5;

const subscribeSessions = () => () => {};
const getSessionsSnapshot = () => getSessions().length > 0;
const getSessionsServerSnapshot = () => false;

export default function UploadPage() {
  const router = useRouter();
  const { images, addImage, startAnalysis, reset, overallStatus, persona, setPersona, setIntent } = useAnalysis();
  const hasHistory = useSyncExternalStore(subscribeSessions, getSessionsSnapshot, getSessionsServerSnapshot);
  const [readingShot, setReadingShot] = useState(false);
  const [triageQuestions, setTriageQuestions] = useState<TriageQuestion[] | null>(null);
  const [showIntro, setShowIntro] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const count = parseInt(localStorage.getItem(FTUE_KEY) || '0', 10) || 0;
    if (count < FTUE_MAX_SHOWS) setShowIntro(true);
  }, []);

  const dismissIntro = () => {
    if (typeof window !== 'undefined') {
      const count = parseInt(localStorage.getItem(FTUE_KEY) || '0', 10) || 0;
      localStorage.setItem(FTUE_KEY, String(count + 1));
    }
    setShowIntro(false);
  };

  const goAnalyze = () => {
    startAnalysis();
    router.push('/processing');
  };

  const handleAnalyze = async () => {
    if (images.length === 0 || readingShot) return;
    setReadingShot(true);
    try {
      const first = images[0];
      const base64 = await resizeImageToBase64(first.file, 768);
      const res = await fetch('/api/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ base64 }),
      });
      const data: { questions?: TriageQuestion[] } = res.ok ? await res.json() : { questions: [] };
      const qs = Array.isArray(data.questions) ? data.questions : [];
      if (qs.length > 0) {
        setTriageQuestions(qs);
        setReadingShot(false);
      } else {
        setIntent(null);
        goAnalyze();
      }
    } catch {
      setReadingShot(false);
      setIntent(null);
      goAnalyze();
    }
  };

  const handleSkip = () => {
    setTriageQuestions(null);
    setIntent(null);
    goAnalyze();
  };

  const handleSubmitIntent = (intent: Intent) => {
    setTriageQuestions(null);
    setIntent(intent.answers.length > 0 ? intent : null);
    goAnalyze();
  };

  const busy = readingShot || overallStatus === 'processing';

  return (
    <div className="flex flex-col min-h-dvh bg-panel px-5 py-5">

      {/* Logo row */}
      <div className="flex items-center justify-between mb-4">
        <Link href="/" aria-label="Home" className="flex items-center gap-2 touch-manipulation">
          <span className="w-3 h-3 rounded-full bg-ink shrink-0" aria-hidden="true" />
          <span className="font-display font-bold text-2xl text-ink leading-none">unsuck</span>
        </Link>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowIntro(true)}
            aria-label="What is this?"
            className="h-8 px-3.5 rounded-full border-2 border-ink/30 flex items-center gap-1.5 text-ink/70 touch-manipulation active:bg-ink/5"
          >
            <span className="font-body font-black text-sm leading-none">?</span>
            <span className="font-body font-black text-[10px] uppercase tracking-widest">What&rsquo;s this</span>
          </button>
          {images.length > 0 && (
            <button
              onClick={reset}
              disabled={busy}
              aria-label="Clear photos"
              className="w-8 h-8 rounded-full border-2 border-ink flex items-center justify-center text-ink text-sm touch-manipulation disabled:opacity-40"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Ticket counter rule */}
      <div className="flex items-center gap-2.5 mb-1">
        <span className="font-body font-black text-xs tracking-widest text-blast tabular-nums">
          {String(images.length).padStart(2, '0')}
        </span>
        <div className="flex-1 border-t border-ink/40" />
        <span className="font-body font-black text-xs tracking-widest text-ink/40">05 MAX</span>
      </div>

      {/* Big headline */}
      <h1
        className="font-body font-black text-ink leading-none mb-4"
        style={{ fontSize: 'clamp(36px, 11vw, 44px)', letterSpacing: '-0.02em' }}
      >
        Show me<br />your shots
      </h1>

      {/* Drop zone + camera */}
      <div className="flex flex-col items-center gap-3 mb-4">
        <DropZone />

        {/* Take a photo — opens native camera directly */}
        {images.length < 5 && (
          <label
            htmlFor="camera-capture-input"
            className="flex items-center gap-2 font-body font-black text-sm text-ink/60 hover:text-ink rounded-full border border-ink/20 px-5 py-2 cursor-pointer touch-manipulation transition-colors active:bg-ink/5"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            Take a photo
            <input
              id="camera-capture-input"
              type="file"
              accept="image/*,.heic,.heif,.avif,.webp,.tif,.tiff"
              capture="environment"
              className="sr-only"
              onChange={e => {
                if (!e.target.files) return;
                const available = 5 - images.length;
                Array.from(e.target.files).slice(0, available).forEach(addImage);
                e.target.value = '';
              }}
            />
          </label>
        )}

        {images.length > 0 && <ThumbnailStrip />}
      </div>

      {/* Critic voice */}
      <div className="mb-4">
        <p className="font-body font-black text-xs tracking-widest text-ink/40 uppercase mb-2.5">
          Pick Critic Voice
        </p>
        <div className="flex gap-2" role="radiogroup" aria-label="Critic voice">
          {Object.values(PERSONAS).map((p) => {
            const on = persona === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setPersona(p.id as PersonaId)}
                className={cn(
                  'flex-1 rounded-full px-4 py-2.5 font-body font-black text-sm text-center transition-colors touch-manipulation focus-visible:outline focus-visible:outline-2 focus-visible:outline-blast',
                  on
                    ? 'bg-ink text-panel'
                    : 'bg-transparent text-ink/50 border border-ink/25'
                )}
              >
                {on ? '● ' : '○ '}{p.label}
              </button>
            );
          })}
        </div>
        {/* What this persona sounds like */}
        <div className="mt-3.5 space-y-2.5">
          <p className="font-body text-sm text-ink/85 leading-snug">
            {PERSONAS[persona].blurb}
          </p>
          <div className="border-l-[3px] border-blast pl-3 py-0.5">
            <p className="font-body font-black text-[9px] tracking-widest text-blast uppercase leading-none mb-1">
              Sample →
            </p>
            <p className="font-display italic text-[13px] text-ink/60 leading-snug" style={{ fontWeight: 500 }}>
              {PERSONAS[persona].example}
            </p>
          </div>
        </div>
      </div>

      {/* Dotted ticket rule */}
      <div className="border-t-2 border-dotted border-ink/35 mb-4" />

      {/* Privacy + barcode row */}
      <div className="flex items-center justify-between mb-5">
        <p className="font-body text-xs text-ink/50 leading-snug max-w-[160px]">
          <strong className="text-ink font-bold">Nothing stored.</strong> Read once, then gone.
        </p>
        <Barcode />
      </div>

      {/* CTA */}
      <button
        onClick={handleAnalyze}
        disabled={busy || images.length === 0}
        aria-disabled={busy || images.length === 0}
        aria-busy={readingShot}
        className="w-full bg-blast text-ink rounded-full py-4 font-body font-black text-base uppercase tracking-wide disabled:opacity-40 active:opacity-80 touch-manipulation focus-visible:outline focus-visible:outline-4 focus-visible:outline-blast focus-visible:outline-offset-2 transition-opacity"
      >
        {readingShot ? 'Reading your shot…' : 'Roast my photos →'}
      </button>

      {images.length === 0 && (
        <p className="text-center font-body text-xs text-ink/35 mt-3">
          Add a photo above to get started
        </p>
      )}

      {hasHistory && (
        <Link href="/stats" className="block font-body text-xs text-ink/40 text-center mt-2 touch-manipulation">
          ↩ Your stats are saved — new shots show your progress →
        </Link>
      )}

      {triageQuestions && triageQuestions.length > 0 && (
        <IntentModal
          questions={triageQuestions}
          onSkip={handleSkip}
          onSubmit={handleSubmitIntent}
        />
      )}

      {showIntro && <FTUEIntro onDismiss={dismissIntro} />}
    </div>
  );
}
