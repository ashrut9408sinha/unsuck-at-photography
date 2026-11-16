'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useAnalysis } from '@/context/AnalysisContext';
import VersusCard from '@/components/battle/VersusCard';
import RoundStats from '@/components/summary/RoundStats';
import Barcode from '@/components/upload/Barcode';
import { resizeImageToBase64 } from '@/lib/colorAnalysis';
import { getSessions, recordRound, scoresForSlot, RoundResult } from '@/lib/storage';
import { cn } from '@/lib/utils';
import { BattleMetric, BattleVerdict, MatchMode } from '@/types';

const METRICS: { id: BattleMetric; label: string }[] = [
  { id: 'composition', label: 'Composition' },
  { id: 'vibe', label: 'Vibe' },
  { id: 'creativity', label: 'Creativity' },
  { id: 'roast', label: 'Roast' },
  { id: 'goofy', label: 'Goofiness' },
];

const subscribeSessions = () => () => {};
const getSessionsSnapshot = () => getSessions().length > 0;
const getSessionsServerSnapshot = () => false;

interface Shot {
  file: File;
  url: string;
}

function PhotoSlot({ shot, label, onPick, disabled }: { shot: Shot | null; label: string; onPick: (f: File) => void; disabled: boolean }) {
  return (
    <label
      className={cn(
        'relative w-[150px] h-[150px] rounded-full bg-ink overflow-hidden flex flex-col items-center justify-center text-center shrink-0 cursor-pointer touch-manipulation active:opacity-75',
        disabled && 'opacity-50 pointer-events-none'
      )}
    >
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        disabled={disabled}
        onChange={e => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ''; }}
      />
      {shot ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={shot.url} alt={label} className="absolute inset-0 w-full h-full object-cover" />
      ) : (
        <>
          <span className="font-body font-black text-panel leading-none" style={{ fontSize: 44, lineHeight: 0.8 }} aria-hidden="true">＋</span>
          <span className="font-body font-black text-[11px] tracking-widest text-panel mt-2 uppercase">{label}</span>
        </>
      )}
    </label>
  );
}

export default function HomePage() {
  const router = useRouter();
  const { persona } = useAnalysis();
  const hasHistory = useSyncExternalStore(subscribeSessions, getSessionsSnapshot, getSessionsServerSnapshot);

  const [mode, setMode] = useState<MatchMode>('battle');
  const [metric, setMetric] = useState<BattleMetric>('vibe');
  const [shotA, setShotA] = useState<Shot | null>(null);
  const [shotB, setShotB] = useState<Shot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ verdict: BattleVerdict; round: RoundResult } | null>(null);

  // Free object URLs when a shot is replaced or the page closes
  useEffect(() => () => { if (shotA) URL.revokeObjectURL(shotA.url); }, [shotA]);
  useEffect(() => () => { if (shotB) URL.revokeObjectURL(shotB.url); }, [shotB]);

  const pick = (set: (s: Shot) => void) => (file: File) => {
    setError(null);
    set({ file, url: URL.createObjectURL(file) });
  };

  const isBattle = mode === 'battle';
  const ready = isBattle ? !!shotA : !!shotA && !!shotB;

  const startBattle = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const base64 = await resizeImageToBase64(file, 768);
      const res = await fetch('/api/battle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create', base64, metric, persona, sessionId: crypto.randomUUID() }),
      });
      const data = await res.json();
      if (!data.id) throw new Error(data.error || 'Could not start the battle');
      router.push(`/battle/${data.id}?owner=true`);
    } catch {
      setError('Could not start the battle — try again');
      setBusy(false);
    }
  };

  const runCompare = async () => {
    if (!shotA || !shotB) return;
    setBusy(true);
    setError(null);
    try {
      const [base64A, base64B] = await Promise.all([
        resizeImageToBase64(shotA.file, 768),
        resizeImageToBase64(shotB.file, 768),
      ]);
      const res = await fetch('/api/battle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'compare', base64A, base64B, metric, persona }),
      });
      const data = await res.json();
      if (!data.verdict) {
        setError(data.error || 'The judge didn’t answer — try again');
        setBusy(false);
        return;
      }
      const verdict: BattleVerdict = data.verdict;

      // Both shots are yours — your stats move by their average
      const a = scoresForSlot(verdict, 'A');
      const b = scoresForSlot(verdict, 'B');
      const scores = Object.fromEntries(
        (Object.keys(a) as (keyof typeof a)[]).map(k => [k, (a[k] + b[k]) / 2])
      ) as typeof a;
      const fix = verdict.winner === 'A' ? verdict.fixB : verdict.fixA;
      const round = recordRound({ id: `compare:${crypto.randomUUID()}`, kind: 'compare', scores, homework: fix ? [fix] : [] });

      setResult({ verdict, round });
      window.scrollTo(0, 0);
    } catch {
      setError('The judge didn’t answer — try again');
    }
    setBusy(false);
  };

  const handleCta = () => {
    if (!ready || busy) return;
    if (isBattle && shotA) startBattle(shotA.file);
    else runCompare();
  };

  if (result && shotA && shotB) {
    const winner = result.verdict.winner === 'A' ? shotA : shotB;
    return (
      <div className="min-h-dvh bg-panel overflow-y-auto">
        <VersusCard
          photoAUrl={shotA.url}
          photoBUrl={shotB.url}
          verdict={result.verdict}
          metric={metric}
          isOwner
          mode="compare"
          onRematch={() => { setResult(null); setShotA(null); setShotB(null); }}
          onBattleWithWinner={() => startBattle(winner.file)}
        />
        <RoundStats before={result.round.before} after={result.round.after} />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-dvh bg-panel px-5 py-5">

      {/* Logo row */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-ink shrink-0" aria-hidden="true" />
          <span className="font-display font-bold text-2xl text-ink leading-none">unsuck</span>
        </div>
        {hasHistory && (
          <Link
            href="/stats"
            className="h-8 px-3.5 rounded-full border-2 border-ink/30 flex items-center text-ink/70 font-body font-black text-[10px] uppercase tracking-widest touch-manipulation active:bg-ink/5"
          >
            Your stats
          </Link>
        )}
      </div>

      {/* Mode */}
      <div className="flex gap-2 mb-5" role="radiogroup" aria-label="Mode">
        {(['battle', 'compare'] as MatchMode[]).map(m => {
          const on = mode === m;
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => { setMode(m); setError(null); }}
              disabled={busy}
              className={cn(
                'flex-1 rounded-full px-4 py-2.5 font-body font-black text-sm text-center transition-colors touch-manipulation focus-visible:outline focus-visible:outline-2 focus-visible:outline-blast',
                on ? 'bg-ink text-panel' : 'bg-transparent text-ink/50 border border-ink/25'
              )}
            >
              {on ? '● ' : '○ '}{m === 'battle' ? 'Battle' : 'Compare'}
            </button>
          );
        })}
      </div>

      {/* Big headline */}
      <h1
        className="font-body font-black text-ink leading-none mb-5"
        style={{ fontSize: 'clamp(36px, 11vw, 44px)', letterSpacing: '-0.02em' }}
      >
        {isBattle ? <>Let’s see who<br />sucks more</> : <>Which one<br />sucks less?</>}
      </h1>

      {/* Slots */}
      <div className="flex items-center justify-center mb-5">
        <PhotoSlot shot={shotA} label={isBattle ? 'Your shot' : 'Shot 1'} onPick={pick(setShotA)} disabled={busy} />
        <span className="w-9 h-9 rounded-full bg-blast -mx-2.5 relative z-10 flex items-center justify-center font-body font-black text-[11px] text-ink shrink-0" aria-hidden="true">
          VS
        </span>
        {isBattle ? (
          <div className="w-[150px] h-[150px] rounded-full border-2 border-dashed border-ink/35 flex flex-col items-center justify-center text-center shrink-0">
            <span className="font-body font-black text-3xl text-ink/35 leading-none">?</span>
            <span className="font-body font-black text-[11px] tracking-widest text-ink/50 mt-1.5 uppercase">Friend’s shot</span>
          </div>
        ) : (
          <PhotoSlot shot={shotB} label="Shot 2" onPick={pick(setShotB)} disabled={busy} />
        )}
      </div>

      {/* Judge on */}
      <div className="mb-5">
        <p className="font-body font-black text-xs tracking-widest text-ink/40 uppercase mb-2.5">Judge on</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Judge on">
          {METRICS.map(m => {
            const on = metric === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setMetric(m.id)}
                disabled={busy}
                className={cn(
                  'rounded-full px-3.5 py-2.5 font-body font-black text-[13px] transition-colors touch-manipulation focus-visible:outline focus-visible:outline-2 focus-visible:outline-blast',
                  on ? 'bg-ink text-panel' : 'bg-transparent text-ink/50 border border-ink/25'
                )}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dotted ticket rule */}
      <div className="border-t-2 border-dotted border-ink/35 mb-4" />

      {/* Fine print + barcode row */}
      <div className="flex items-center justify-between mb-5">
        <p className="font-body text-xs text-ink/50 leading-snug max-w-[170px]">
          {isBattle
            ? <>Your friend adds theirs from the link. <strong className="text-ink font-bold">One verdict, no rematches.</strong></>
            : <><strong className="text-ink font-bold">Nothing stored.</strong> Read once, then gone.</>}
        </p>
        <Barcode />
      </div>

      <div className="flex-1" />

      {error && (
        <p role="alert" className="font-body text-xs text-danger text-center mb-2">{error}</p>
      )}

      {/* CTA */}
      <button
        onClick={handleCta}
        disabled={!ready || busy}
        aria-disabled={!ready || busy}
        aria-busy={busy}
        className="w-full bg-blast text-ink rounded-full py-4 font-body font-black text-base uppercase tracking-wide disabled:opacity-40 active:opacity-80 touch-manipulation focus-visible:outline focus-visible:outline-4 focus-visible:outline-blast focus-visible:outline-offset-2 transition-opacity"
      >
        {busy
          ? (isBattle ? 'Setting up…' : 'Judging…')
          : (isBattle ? 'Send challenge →' : 'Judge them →')}
      </button>

      <Link href="/roast" className="block text-center font-body text-xs text-ink/50 mt-3 touch-manipulation">
        Just roast one photo →
      </Link>
    </div>
  );
}
