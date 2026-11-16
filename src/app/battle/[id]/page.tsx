'use client';

import { Suspense, useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { BattleVerdict, BattleMetric, PersonaId } from '@/types';
import { resizeImageToBase64 } from '@/lib/colorAnalysis';
import VersusCard from '@/components/battle/VersusCard';
import RoundStats from '@/components/summary/RoundStats';
import { recordRound, scoresForSlot, RoundResult } from '@/lib/storage';

interface PublicBattle {
  id: string;
  photoAUrl: string;
  photoASessionId: string;
  photoBUrl?: string;
  photoBSessionId?: string;
  metric: BattleMetric;
  persona: PersonaId;
  verdictJson?: string;
  createdAt: number;
  resolvedAt?: number;
}

const METRIC_LABELS: Record<BattleMetric, string> = {
  composition: 'Composition',
  vibe: 'Vibe',
  creativity: 'Creativity',
  roast: 'Roast-worthiness',
  goofy: 'Goofiness',
};

function LoadingView() {
  return (
    <div className="min-h-dvh bg-panel flex items-center justify-center">
      <div className="text-center space-y-3">
        <div className="w-3 h-3 rounded-full bg-blast mx-auto animate-pulse" />
        <p className="font-body font-black text-xs text-ink/40 uppercase tracking-widest">Loading…</p>
      </div>
    </div>
  );
}

function BattlePageInner() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const isOwner = searchParams.get('owner') === 'true';

  const [battle, setBattle] = useState<PublicBattle | null>(null);
  const [verdict, setVerdict] = useState<BattleVerdict | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [round, setRound] = useState<RoundResult | null>(null);

  // Fold this battle into the player's stats. Called only where a player's verdict
  // arrives (owner load/poll, opponent submit) — spectators never count. Repeats are ignored.
  const recordMine = useCallback((v: BattleVerdict, slot: 'A' | 'B') => {
    const fix = slot === 'A' ? v.fixA : v.fixB;
    setRound(recordRound({
      id: `battle:${id}:${slot}`,
      kind: 'battle',
      scores: scoresForSlot(v, slot),
      homework: fix ? [fix] : [],
    }));
  }, [id]);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchBattle = useCallback(async () => {
    try {
      const r = await fetch(`/api/battle?id=${id}`);
      if (!r.ok) { setError('Battle not found or expired'); setLoading(false); return; }
      const data: PublicBattle = await r.json();
      setBattle(data);
      if (data.verdictJson) {
        const v: BattleVerdict = JSON.parse(data.verdictJson);
        setVerdict(v);
        if (isOwner) recordMine(v, 'A');
      }
      setLoading(false);
    } catch {
      setError('Failed to load battle');
      setLoading(false);
    }
  }, [id, isOwner, recordMine]);

  useEffect(() => { fetchBattle(); }, [fetchBattle]);

  // Poll every 5s if owner is waiting for opponent
  useEffect(() => {
    if (!isOwner || verdict || !battle || battle.verdictJson) return;
    pollRef.current = setInterval(async () => {
      const r = await fetch(`/api/battle?id=${id}`);
      if (!r.ok) return;
      const data: PublicBattle = await r.json();
      if (data.verdictJson) {
        const v: BattleVerdict = JSON.parse(data.verdictJson);
        setBattle(data);
        setVerdict(v);
        recordMine(v, 'A');
        if (pollRef.current) clearInterval(pollRef.current);
      }
    }, 5000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [id, isOwner, verdict, battle, recordMine]);

  const handleOpponentUpload = useCallback(async (file: File) => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const base64 = await resizeImageToBase64(file, 768);
      const r = await fetch('/api/battle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'respond', id, base64, sessionId: crypto.randomUUID() }),
      });
      const data = await r.json();
      if (data.verdict) {
        setVerdict(data.verdict);
        recordMine(data.verdict, 'B');
        await fetchBattle();
      } else {
        // Stay on the upload view so they can retry
        setSubmitError(data.error || 'The judge tripped up. Try again.');
      }
    } catch {
      setSubmitError('Failed to submit photo — please try again');
    }
    setSubmitting(false);
  }, [id, submitting, fetchBattle, recordMine]);

  const handleShare = useCallback(async () => {
    const shareUrl = `${window.location.origin}/battle/${id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Beat my ${battle?.metric ? METRIC_LABELS[battle.metric] : 'photo'}!`,
          text: `Think you can beat my photo on ${battle?.metric ? METRIC_LABELS[battle.metric] : 'this metric'}? Let the AI decide.`,
          url: shareUrl,
        });
      } catch { /* cancelled */ }
    } else {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [id, battle]);

  if (loading) return <LoadingView />;

  if (error || !battle) {
    return (
      <div className="min-h-dvh bg-panel flex flex-col items-center justify-center px-5 gap-4">
        <span className="w-3 h-3 rounded-full bg-ink" />
        <p className="font-body font-black text-lg text-ink text-center">{error || 'Battle not found'}</p>
        <button onClick={() => router.push('/')} className="font-body font-black text-sm text-ink/50 underline touch-manipulation">
          Go home
        </button>
      </div>
    );
  }

  // Verdict view — both photos + VS card
  if (verdict && battle.photoBUrl) {
    return (
      <div className="min-h-dvh bg-panel overflow-y-auto">
        <VersusCard
          photoAUrl={battle.photoAUrl}
          photoBUrl={battle.photoBUrl}
          verdict={verdict}
          metric={battle.metric}
          isOwner={isOwner}
          onRematch={() => router.push('/')}
        />
        {round && <RoundStats before={round.before} after={round.after} />}
      </div>
    );
  }

  // Owner waiting — share link, poll for result
  if (isOwner) {
    const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/battle/${id}` : '';
    return (
      <div className="flex flex-col min-h-dvh bg-panel px-5 py-5">
        {/* Logo */}
        <div className="flex items-center gap-2 mb-5">
          <span className="w-3 h-3 rounded-full bg-ink shrink-0" aria-hidden="true" />
          <span className="font-display font-bold text-2xl text-ink leading-none">unsuck</span>
        </div>

        {/* Their photo */}
        <div className="relative mb-4">
          <div className="absolute -top-3.5 right-5 w-8 h-8 rounded-full bg-blast z-10 pointer-events-none" aria-hidden="true" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={battle.photoAUrl} alt="Your photo" className="w-full object-cover" style={{ aspectRatio: '4/3' }} />
        </div>

        {/* Metric */}
        <div className="mb-3">
          <p className="font-body font-black text-[10px] tracking-widest text-ink/40 uppercase mb-1">Competing on</p>
          <p className="font-body font-black text-2xl text-ink uppercase leading-tight">{METRIC_LABELS[battle.metric]}</p>
        </div>

        <div className="border-t-2 border-dotted border-ink/35 mb-4" />

        {/* Waiting animation */}
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 mb-6">
          <div className="flex gap-1.5">
            {[0, 150, 300].map(delay => (
              <div key={delay} className="w-2 h-2 rounded-full bg-blast animate-bounce" style={{ animationDelay: `${delay}ms` }} />
            ))}
          </div>
          <p className="font-body font-black text-xl text-ink uppercase">Waiting for opponent</p>
          <p className="font-body text-xs text-ink/50 max-w-[220px] leading-snug">
            Share the link — they upload their shot and the AI judges instantly
          </p>
        </div>

        {/* Share link display */}
        <div className="bg-ink/5 rounded-2xl px-4 py-3 mb-3 flex items-center gap-3">
          <p className="font-body text-xs text-ink/50 flex-1 truncate">{shareUrl}</p>
          <button
            onClick={handleShare}
            className="font-body font-black text-xs text-blast uppercase shrink-0 touch-manipulation"
          >
            {copied ? 'Copied!' : 'Copy'}
          </button>
        </div>

        <button
          onClick={handleShare}
          className="w-full bg-blast text-ink rounded-full py-4 font-body font-black text-base uppercase tracking-wide touch-manipulation active:opacity-80"
        >
          Share challenge →
        </button>
      </div>
    );
  }

  // Opponent upload view
  return (
    <div className="flex flex-col min-h-dvh bg-panel px-5 py-5">
      {/* Logo */}
      <div className="flex items-center gap-2 mb-4">
        <span className="w-3 h-3 rounded-full bg-ink shrink-0" aria-hidden="true" />
        <span className="font-display font-bold text-2xl text-ink leading-none">unsuck</span>
      </div>

      {/* Headline */}
      <h1
        className="font-body font-black text-ink uppercase leading-none mb-4"
        style={{ fontSize: 'clamp(32px, 10vw, 40px)', letterSpacing: '-0.02em' }}
      >
        Beat this<br />photo →
      </h1>

      {/* Challenge photo */}
      <div className="relative mb-4">
        <div className="absolute -top-3.5 right-5 w-8 h-8 rounded-full bg-blast z-10 pointer-events-none" aria-hidden="true" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={battle.photoAUrl} alt="Challenge photo" className="w-full object-cover" style={{ aspectRatio: '4/3' }} />
        <div className="absolute bottom-3 left-3">
          <span className="font-body font-black text-[10px] tracking-wide bg-ink text-panel rounded-full px-3 py-1.5 uppercase">
            Competing on {METRIC_LABELS[battle.metric]}
          </span>
        </div>
      </div>

      <div className="border-t-2 border-dotted border-ink/35 mb-4" />

      {/* Upload area */}
      <div className="flex-1 flex flex-col gap-3">
        <p className="font-body font-black text-[10px] tracking-widest text-ink/40 uppercase">Your shot</p>
        {submitError && !submitting && (
          <p role="alert" className="font-body text-xs text-danger">{submitError}</p>
        )}

        <label
          className={`flex flex-col items-center justify-center border-2 border-dashed border-ink/25 rounded-2xl py-10 cursor-pointer touch-manipulation transition-colors ${submitting ? 'opacity-50 pointer-events-none' : 'hover:border-blast/50 active:bg-ink/5'}`}
        >
          {submitting ? (
            <div className="text-center space-y-2">
              <div className="w-3 h-3 rounded-full bg-blast mx-auto animate-pulse" />
              <p className="font-body font-black text-sm text-ink/60 uppercase tracking-wide">Judging…</p>
              <p className="font-body text-xs text-ink/40">This takes a few seconds</p>
            </div>
          ) : (
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-blast/15 flex items-center justify-center mx-auto">
                <span className="font-body font-black text-2xl text-blast leading-none">+</span>
              </div>
              <p className="font-body font-black text-sm text-ink uppercase tracking-wide">Pick your photo</p>
              <p className="font-body text-xs text-ink/40">AI judges in seconds</p>
            </div>
          )}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={submitting}
            onChange={e => { const f = e.target.files?.[0]; if (f) handleOpponentUpload(f); }}
          />
        </label>

        {!submitting && (
          <label className="flex items-center justify-center gap-2 font-body font-black text-sm text-ink/60 hover:text-ink rounded-full border border-ink/20 px-5 py-2 cursor-pointer touch-manipulation transition-colors active:bg-ink/5">
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            Take a photo
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              disabled={submitting}
              onChange={e => { const f = e.target.files?.[0]; if (f) handleOpponentUpload(f); }}
            />
          </label>
        )}
      </div>
    </div>
  );
}

export default function BattlePage() {
  return (
    <Suspense fallback={<LoadingView />}>
      <BattlePageInner />
    </Suspense>
  );
}
