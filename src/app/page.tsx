'use client';

import { useRouter } from 'next/navigation';
import { track, deviceHeaders } from '@/lib/track';
import { useEffect, useState } from 'react';
import { useAnalysis } from '@/context/AnalysisContext';
import VersusCard from '@/components/battle/VersusCard';
import YourBattles from '@/components/battle/YourBattles';
import StatsChip from '@/components/summary/StatsChip';
import ThemeToggle from '@/components/ui/ThemeToggle';
import { BackButton, Logo, MetricPill, METRIC_LABELS } from '@/components/ui/kit';
import SwipeAction from '@/components/ui/SwipeAction';
import ScanOverlay from '@/components/roast/ScanOverlay';
import { resizeImageToBase64 } from '@/lib/colorAnalysis';
import { normalizePhoto } from '@/lib/photoFile';
import { recordRound, scoresForSlot, RoundResult } from '@/lib/storage';
import { addMyBattle, getName, setName as saveName, setPendingShot, takePendingShot } from '@/lib/me';
import { BattleMetric, BattleVerdict } from '@/types';

interface Shot {
  file: File;
  url: string;
}

type Stage = 'home' | 'pick' | 'compare' | 'compared';

// Opens the photo picker straight from a swipe or tap (must run inside that gesture)
function pickPhoto(onPick: (f: File) => void) {
  const i = document.createElement('input');
  i.type = 'file';
  i.accept = 'image/*,.heic,.heif,.avif,.webp,.tif,.tiff';
  i.onchange = () => { const f = i.files?.[0]; if (f) onPick(f); };
  i.click();
}

function toShot(file: File): Shot {
  return { file, url: URL.createObjectURL(file) };
}

// A file input dressed as whatever its children are
function PhotoInput({ onPick, className, children, label, disabled }: {
  onPick: (f: File) => void; className: string; children: React.ReactNode; label: string; disabled?: boolean;
}) {
  return (
    <label className={`${className} cursor-pointer touch-manipulation ${disabled ? 'opacity-50 pointer-events-none' : ''}`} aria-label={label}>
      <input
        type="file"
        accept="image/*,.heic,.heif,.avif,.webp,.tif,.tiff"
        className="sr-only"
        disabled={disabled}
        onChange={e => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ''; }}
      />
      {children}
    </label>
  );
}

export default function HomePage() {
  const router = useRouter();
  const { persona } = useAnalysis();

  const [stage, setStage] = useState<Stage>('home');
  const [metric, setMetric] = useState<BattleMetric>('vibe');
  const [name, setName] = useState('');
  const [shotA, setShotA] = useState<Shot | null>(null);
  const [shotB, setShotB] = useState<Shot | null>(null);
  const [busy, setBusy] = useState<null | 'battle' | 'compare'>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ verdict: BattleVerdict; round: RoundResult; scores?: { A?: number; B?: number } | null; criteria?: { A?: Record<string, number>; B?: Record<string, number> } } | null>(null);

  // localStorage only exists in the browser — read after mount to keep hydration clean.
  // A shot handed over from the roast card ("Challenge a friend with it") opens straight on "Now what?".
  useEffect(() => {
    setName(getName());
    const handed = takePendingShot('pick');
    if (handed) { setShotA(toShot(handed)); setStage('pick'); return; }
    // First visit ever: the one-page welcome first
    try {
      if (!localStorage.getItem('unsuck_intro_seen') && !localStorage.getItem('unsuck_sessions')) router.replace('/welcome');
    } catch { /* storage blocked: skip the welcome */ }
  }, [router]);

  // Free object URLs when a shot is replaced or the page closes
  useEffect(() => () => { if (shotA) URL.revokeObjectURL(shotA.url); }, [shotA]);
  useEffect(() => () => { if (shotB) URL.revokeObjectURL(shotB.url); }, [shotB]);

  useEffect(() => { window.scrollTo(0, 0); }, [stage]);

  // The phone's back gesture steps back through home's stages instead of leaving the app
  useEffect(() => {
    if (stage !== 'home' && window.history.state?.unsuckStage !== stage) window.history.pushState({ ...window.history.state, unsuckStage: stage }, '');
  }, [stage]);
  useEffect(() => {
    const back = (e: PopStateEvent) => {
      const to = (e.state?.unsuckStage as Stage | undefined) ?? 'home';
      setStage(to);
      if (to === 'home') { setShotA(null); setShotB(null); setResult(null); }
      if (to === 'pick') { setShotB(null); setResult(null); }
    };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);

  // Every picked photo is normalised first (HEIC → JPEG off Safari); a format that won't open says so
  const accept = (file: File, then: (f: File) => void) => {
    setError(null);
    normalizePhoto(file).then(then).catch((e: Error) => { track('photo_error'); setError(e.message); });
  };

  const pickFirst = (file: File) => accept(file, f => {
    track('shot_added');
    setShotA(toShot(f));
    setStage('pick');
  });

  const changeName = (v: string) => {
    setName(v);
    saveName(v.trim());
  };

  const startBattle = async (file: File) => {
    setBusy('battle');
    setError(null);
    try {
      const base64 = await resizeImageToBase64(file, 768);
      const res = await fetch('/api/battle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...deviceHeaders() },
        body: JSON.stringify({ action: 'create', base64, metric, persona, name: name.trim(), sessionId: crypto.randomUUID() }),
      });
      const data = await res.json();
      if (!data.id) throw new Error(data.error);
      addMyBattle({ id: data.id, role: 'A', metric, createdAt: Date.now() });
      setPendingShot(file, 'battle', data.id);
      router.push(`/battle/${data.id}?owner=true`);
    } catch {
      setError('Couldn’t set up the battle. Try again.');
      setBusy(null);
    }
  };

  // Swipe to challenge: the id is made here so the share sheet opens inside the swipe gesture
  // (iOS refuses share after a network wait). The link is copied too; the battle saves meanwhile.
  const swipeChallenge = (file: File) => {
    if (busy) return;
    track('swipe_challenge');
    // 16 random bytes: battle links can't be guessed
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    const url = `${window.location.origin}/battle/${id}`;
    const who = name.trim() ? `${name.trim()} thinks` : 'I think';
    const text = `${who} this beats yours. ${METRIC_LABELS[metric]} battle, add your shot:`;
    navigator.clipboard?.writeText(`${text} ${url}`).catch(() => {});
    // Fire and forget: the share sheet can stay open as long as the user likes, we don't wait on it
    if (navigator.share) navigator.share({ title: `${METRIC_LABELS[metric]} battle`, text, url }).catch(() => {});

    setBusy('battle');
    setError(null);
    const created = (async () => {
      const base64 = await resizeImageToBase64(file, 768);
      const res = await fetch('/api/battle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...deviceHeaders() },
        body: JSON.stringify({ action: 'create', id, base64, metric, persona, name: name.trim(), sessionId: crypto.randomUUID() }),
      });
      const data = await res.json();
      if (data.id !== id) throw new Error(data.error);
    })();

    created
      .then(() => {
        addMyBattle({ id, role: 'A', metric, createdAt: Date.now() });
        track('battle_sent');
        setPendingShot(file, 'battle', id);
        router.push(`/battle/${id}?owner=true&sent=1`);
      })
      .catch(() => { setError('Couldn’t set up the battle, so that link won’t work. Swipe again.'); setBusy(null); });
  };

  // Swipe to compare / Compare again: the picker opens at once, and the Judge starts as soon as shot 2 is in
  const pickSecond = () => { track('swipe_compare'); pickPhoto(raw => accept(raw, f => {
    setResult(null);
    setShotB(toShot(f));
    setStage('compare');
    runCompare(shotA?.file, f);
  })); };

  const roast = (file: File) => {
    track('swipe_roast');
    setPendingShot(file, 'roast');
    router.push('/roast');
  };

  const runCompare = async (fileA = shotA?.file, fileB = shotB?.file) => {
    if (!fileA || !fileB || busy) return;
    setBusy('compare');
    setError(null);
    try {
      const [base64A, base64B] = await Promise.all([
        resizeImageToBase64(fileA, 768),
        resizeImageToBase64(fileB, 768),
      ]);
      const res = await fetch('/api/battle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...deviceHeaders() },
        body: JSON.stringify({ action: 'compare', base64A, base64B, metric, persona }),
      });
      const data = await res.json();
      if (!data.verdict) {
        setError(data.error || 'The Judge didn’t answer. Try again.');
        setBusy(null);
        return;
      }
      const verdict: BattleVerdict = data.verdict;

      // Both shots are yours: your stats move by their average
      const a = scoresForSlot(verdict, 'A');
      const b = scoresForSlot(verdict, 'B');
      const scores = Object.fromEntries(
        (Object.keys(a) as (keyof typeof a)[]).map(k => [k, (a[k] + b[k]) / 2])
      ) as typeof a;
      const fix = verdict.winner === 'A' ? verdict.fixB : verdict.fixA;
      const round = recordRound({ id: `compare:${crypto.randomUUID()}`, kind: 'compare', scores, homework: fix ? [fix] : [] });

      setResult({ verdict, round, scores: data.scores ?? null, criteria: data.criteria });
      track('compare_done');
      setStage('compared');
    } catch {
      setError('The Judge didn’t answer. Try again.');
    }
    setBusy(null);
  };

  // ── Compare verdict ──────────────────────────────────────────────
  if (stage === 'compared' && result && shotA && shotB) {
    const wonA = result.verdict.winner === 'A';
    const winner = wonA ? shotA : shotB;
    const winnerName = wonA ? 'Shot 1' : 'Shot 2';
    const loserName = wonA ? 'shot 2' : 'shot 1';
    return (
      <>
        <VersusCard
          mode="compare"
          scores={result.scores ?? null}
          criteria={result.criteria}
          photoAUrl={shotA.url}
          photoBUrl={shotB.url}
          verdict={result.verdict}
          metric={metric}
          labelA="Shot 1"
          labelB="Shot 2"
          mine={null}
          kicker="● Post this one"
          headline={winnerName}
          fix={{ label: `Fix ${loserName} →`, text: wonA ? result.verdict.fixB : result.verdict.fixA }}
          round={result.round}
          primary={{
            label: busy === 'battle' ? 'Setting up…' : `Battle a friend with ${winnerName.toLowerCase()} →`,
            onClick: () => { track('compare_to_battle'); startBattle(winner.file); },
            busy: !!busy,
          }}
          secondary={{
            label: 'Compare again',
            onClick: pickSecond,
          }}
          onBack={() => { setResult(null); setShotB(null); setStage('pick'); }}
        />
        {error && <p role="alert" className="font-body text-xs text-danger text-center -mt-2 pb-4">{error}</p>}
      </>
    );
  }

  // ── Compare: the Judge is looking at both ────────────────────────
  if (stage === 'compare' && shotA && shotB && busy === 'compare') {
    return (
      <div className="min-h-dvh flex flex-col px-5 py-5">
        <div className="flex items-center justify-between mb-4">
          <Logo size="sm" href={null} />
          <span className="font-body font-black text-[10px] tracking-[0.12em] uppercase text-ink/45">{METRIC_LABELS[metric]} compare</span>
        </div>
        <h1 className="font-body font-black text-[34px] leading-none tracking-tight mb-5">Which one<br />sucks less?</h1>
        <div className="grid grid-cols-2 gap-3">
          {[shotA, shotB].map((s, i) => (
            <div key={i} className="min-w-0 rise-in" style={{ animationDelay: `${i * 90}ms` }}>
              <div className="relative aspect-[3/4] overflow-hidden bg-ink/10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.url} alt={`Shot ${i + 1}`} className="absolute inset-0 w-full h-full object-cover" />
                <ScanOverlay caption={false} />
              </div>
              <p className="font-body font-black text-[10px] tracking-[0.12em] uppercase text-ink/45 mt-1.5">Shot {i + 1}</p>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3 mt-6" role="status">
          <span className="w-2.5 h-2.5 rounded-full bg-blast motion-safe:animate-pulse" aria-hidden="true" />
          <p className="font-body font-black text-[15px]">The Judge is comparing…</p>
        </div>
        <p className="font-body text-[13px] text-ink/55 mt-1">Looking at your {METRIC_LABELS[metric].toLowerCase()}, then picking one.</p>
      </div>
    );
  }

  // ── Compare: add shot 2 ──────────────────────────────────────────
  if (stage === 'compare' && shotA) {
    return (
      <div className="min-h-dvh flex flex-col px-5 py-5">
        <div className="flex items-center justify-between mb-5">
          <BackButton onClick={() => { setShotB(null); setError(null); setStage('pick'); }} />
          <Logo size="sm" href={null} />
          <span className="w-11" />
        </div>

        <h1 className="font-body font-black leading-none tracking-tight mb-7" style={{ fontSize: 'clamp(36px, 11vw, 44px)' }}>
          Which one<br />sucks less?
        </h1>

        <div className="flex items-center justify-center mb-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shotA.url} alt="Shot 1" className="w-[150px] h-[150px] rounded-full object-cover shrink-0" />
          <span className="w-9 h-9 rounded-full bg-blast -mx-2.5 relative z-10 flex items-center justify-center font-body font-black text-[11px] shrink-0" aria-hidden="true">VS</span>
          <PhotoInput
            label={shotB ? 'Change shot 2' : 'Add shot 2'}
            onPick={raw => accept(raw, f => { setShotB(toShot(f)); runCompare(shotA.file, f); })}
            disabled={!!busy}
            className="relative w-[150px] h-[150px] rounded-full bg-ink overflow-hidden flex flex-col items-center justify-center shrink-0 active:opacity-75"
          >
            {shotB ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shotB.url} alt="Shot 2" className="absolute inset-0 w-full h-full object-cover" />
            ) : (
              <>
                <span className="font-body font-black text-panel text-[40px] leading-[0.8]" aria-hidden="true">＋</span>
                <span className="font-body font-black text-[11px] tracking-[0.12em] text-panel mt-2">SHOT 2</span>
              </>
            )}
          </PhotoInput>
        </div>

        <div className="flex justify-center">
          <MetricPill value={metric} onChange={setMetric} disabled={!!busy} />
        </div>

        <div className="flex-1 min-h-8" />

        {error && <p role="alert" className="font-body text-xs text-danger text-center mb-2">{error}</p>}
        <SwipeAction label="Swipe to compare" onComplete={() => runCompare()} disabled={!shotB} busy={busy === 'compare'} busyLabel="Judging…" nudge={!!shotB} />
        <p className="font-body text-xs text-ink/50 text-center mt-2.5">Nothing is posted anywhere. Just between you and the Judge.</p>
      </div>
    );
  }

  // ── Shot added: pick what happens ────────────────────────────────
  if (stage === 'pick' && shotA) {
    return (
      <div className="min-h-dvh flex flex-col">
        <div className="px-5 pt-5 flex items-center justify-between">
          <BackButton onClick={() => { setShotA(null); setError(null); setStage('home'); }} />
          <Logo size="sm" href={null} />
          <span className="w-11" />
        </div>

        <div className="px-5 pt-2 relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shotA.url} alt="Your shot" className="w-full max-h-[32dvh] [@media(max-height:640px)]:max-h-[22dvh] object-cover bg-ink/10" />
          <PhotoInput
            label="Change photo"
            onPick={raw => accept(raw, f => setShotA(toShot(f)))}
            disabled={!!busy}
            className="absolute right-8 bottom-3 h-8 px-3.5 rounded-full bg-ink text-panel flex items-center font-body font-black text-[11px] tracking-[0.08em] uppercase"
          >
            Change
          </PhotoInput>
        </div>

        <div className="flex-1 min-h-4" />

        <div className="bg-card rounded-t-3xl px-7 pt-5 flex flex-col gap-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 28px)' }}>
          <p className="font-body font-black text-[22px] tracking-tight">Nice. Now what?</p>

          <div className="flex flex-wrap gap-2">
            <MetricPill value={metric} onChange={setMetric} disabled={!!busy} />
            <label className="h-9 pl-3.5 pr-1.5 rounded-full border border-ink/25 flex items-center gap-1 font-body text-[13px]">
              As
              <input
                value={name}
                onChange={e => changeName(e.target.value)}
                placeholder="your name"
                maxLength={24}
                aria-label="Your name"
                autoComplete="given-name"
                className="w-24 bg-transparent font-bold text-ink placeholder:text-ink/40 placeholder:font-normal px-1 outline-none"
              />
            </label>
          </div>

          {error && <p role="alert" className="font-body text-xs text-danger">{error}</p>}

          <SwipeAction label="Swipe to challenge" onComplete={() => swipeChallenge(shotA.file)} busy={busy === 'battle'} busyLabel="Sending…" />
          <p className="font-body text-[11px] text-ink/45 text-center -mt-2 [@media(max-height:640px)]:hidden">Opens share and copies the link</p>
          <SwipeAction tone="secondary" label="Swipe to compare" onComplete={pickSecond} disabled={!!busy} nudge={false} />
          <p className="font-body text-[11px] text-ink/45 text-center -mt-2 [@media(max-height:640px)]:hidden">Pick your second shot, the Judge starts right away</p>
          <SwipeAction tone="secondary" label="Swipe to roast" onComplete={() => roast(shotA.file)} disabled={!!busy} nudge={false} />
        </div>
      </div>
    );
  }

  // ── Home ─────────────────────────────────────────────────────────
  return (
    <div className="min-h-dvh flex flex-col px-5 py-5">
      <div className="flex items-center justify-between mb-7">
        <Logo />
        <div className="flex items-center gap-2"><ThemeToggle /><StatsChip /></div>
      </div>

      <h1 className="font-body font-black leading-none tracking-tight mb-8" style={{ fontSize: 'clamp(36px, 11vw, 44px)' }}>
        Let’s see who<br />sucks more
      </h1>

      <div className="flex justify-center mb-3.5">
        <PhotoInput
          label="Add your shot"
          onPick={pickFirst}
          className="no-press w-60 h-60 rounded-full bg-ink text-panel flex flex-col items-center justify-center gap-2.5"
        >
          <span className="font-body font-black text-[64px] leading-[0.8]" aria-hidden="true">＋</span>
          <span className="font-body font-black text-xs tracking-[0.12em]">ADD YOUR SHOT</span>
        </PhotoInput>
      </div>
      <p className="font-body text-[13px] text-ink/55 text-center">Then battle a friend, compare two, or get roasted.</p>
      {error && <p role="alert" className="font-body text-xs text-danger text-center mt-3">{error}</p>}

      <div className="flex-1 min-h-8" />

      <YourBattles />
    </div>
  );
}
