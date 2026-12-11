'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { track, deviceHeaders } from '@/lib/track';
import { flushSync } from 'react-dom';
import { useRouter, useSearchParams } from 'next/navigation';
import { Logo, btnPrimary, btnSecondary, eyebrow, SKILL_LABELS, StatsDeltaChip, BackButton } from '@/components/ui/kit';
import { resizeImageToBase64 } from '@/lib/colorAnalysis';
import { extractExif } from '@/lib/exif';
import { normalizePhoto } from '@/lib/photoFile';
import { recordRound, RoundResult } from '@/lib/storage';
import { setPendingShot, takePendingShot } from '@/lib/me';
import { PersonaId, SkillScores, TriageQuestion } from '@/types';
import type { Criteria, RoastFrame, RoastMove, RoastVisual } from '@/lib/claude';
import VisualCard from '@/components/roast/VisualCard';
import { SCORE_WEIGHTS, criterionFor, projectFix, type ScoreArm } from '@/lib/scoreWeights';
import FramingDiagram from '@/components/roast/FramingDiagram';
import MoveDiagram, { TargetRing } from '@/components/roast/MoveDiagram';
import ScanOverlay from '@/components/roast/ScanOverlay';

// The roast as one sequence, so the wait never feels blank:
//   looking → the roast line types onto the photo (fast model, ~2 s)
//   → the photo lifts, the score calculates, 1–2 optional questions (deep model works meanwhile)
//   → the final score lands (answers can move it ±1, with a reason) → the card.

interface Fast { roastLine: string; questions: TriageQuestion[] }
interface Deep { visuals?: RoastVisual[]; score: number; rawScore?: number; arm?: ScoreArm; criteria?: Criteria; praise?: string; fixes: Array<{ observation: string; fix: string; concept?: string; area?: string }>; skills: SkillScores; move?: RoastMove; frame?: RoastFrame }

// How much doing a fix would add to the shown score: the real formula with that criterion raised (scoreWeights.ts)
function fixGain(deep: Deep, fix: { concept?: string; area?: string } | undefined): number {
  const k = fix && deep.criteria ? criterionFor(fix) : null;
  if (!k || !deep.criteria) return 0;
  const { now, next } = projectFix(deep.criteria, k, deep.arm ?? 'base');
  return Math.round((next - now) * 10) / 10;
}
interface Adjust { score: number; reason: string }
type Phase = 'empty' | 'looking' | 'line' | 'lift' | 'card';

const DEEP_TIMEOUT_MS = 32000; // covers the backup critique on a slow call
const WORD_MS = 70; // stagger between words of the roast line

// Phase changes that move the photo run as a View Transition, so it glides instead of jumping
function withTransition(fn: () => void, reduced: boolean) {
  const d = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (reduced || !d.startViewTransition) return fn();
  d.startViewTransition(() => flushSync(fn));
}

function BlurWords({ text, step = WORD_MS }: { text: string; step?: number }) {
  return <>{text.split(' ').map((w, i) => <span key={i} className="blur-word" style={{ animationDelay: `${i * step}ms` }}>{w}&nbsp;</span>)}</>;
}

// ?demo=1 replays canned answers (real outputs from the Nov 17 bake-off) with realistic delays — free to replay
const DEMO = {
  fast: { roastLine: 'Bro’s neck got VIP tickets to this road trip while the Kia steering wheel just wants to drive.', questions: [{ text: 'Were you trying to capture the landscape in the side mirror or your friend’s beard angle?', options: ['The mirror view', 'A candid passenger shot', 'Total accident'] }] },
  editor: 'Shoulder takes half. Mirror holds the story. Crop to it.',
  deep: { visuals: [{ for: 0, type: 'spot', points: [[0.8, 0.62], [0.12, 0.8]] }, { for: 1, type: 'exposure', ev: 0.8, at: [0.45, 0.35] }] as RoastVisual[], score: 6.1, rawScore: 5.4, arm: 'lift' as ScoreArm, criteria: { moment: 6, composition: 4, light: 6, color: 6, sharpness: 5, creativity: 6 }, move: { action: 'step', dir: 'left', target: [0.82, 0.62] } as RoastMove,
    frame: { crop: [0.12, 0.08, 0.6, 0.62], technique: 'frame within a frame', why: 'Let the window and mirror hold the scene, not the shoulder.' } as RoastFrame, skills: { composition: 5, exposure: 5, color: 5, sharpness: 6, creativity: 6 }, fixes: [
    { observation: 'Your driver’s dark blue shirt and out-of-focus shoulder are swallowing the entire right half of the frame.', fix: 'Shift your camera six inches to the left and forward so the shoulder becomes a framing edge, not the main event.', concept: 'Cut the clutter', area: 'COMPOSITION' },
    { observation: 'The shiny Kia logo on the steering wheel is begging for a sponsorship deal in the bottom left.', fix: 'Tilt the lens up just enough to crop out the centre of the wheel while keeping the top rim.', concept: 'Edges', area: 'COMPOSITION' },
    { observation: 'The hilltop temple and palm trees look washed out through the window glass.', fix: 'Roll the window down before you shoot, or nudge Dehaze and Contrast up when you edit.', concept: 'Selective edits', area: 'EDITING' },
  ] },
  adjust: (a: string) => (a.toLowerCase().includes('mirror') ? { score: 6.9, reason: 'You meant the mirror, and it works.' } : { score: 6.1, reason: 'Fair. The shoulder still wins the frame.' }),
};
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

function useReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => {
    const m = window.matchMedia('(prefers-reduced-motion: reduce)');
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setR(m.matches);
    const f = () => setR(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f);
  }, []);
  return r;
}

async function post<T>(body: object): Promise<T> {
  const r = await fetch('/api/roast', { method: 'POST', headers: { 'Content-Type': 'application/json', ...deviceHeaders() }, body: JSON.stringify(body) });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || 'The Judge tripped up. Try again.');
  return d as T;
}

function RoastInner() {
  const router = useRouter();
  const demo = useSearchParams().get('demo') === '1';
  const reduced = useReducedMotion();

  const [phase, setPhase] = useState<Phase>('empty');
  const [file, setFile] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const base64 = useRef<string | null>(null);
  const sessionId = useRef<string>('');

  const [fast, setFast] = useState<Fast | null>(null);
  const [fastFailed, setFastFailed] = useState(false);
  const [deep, setDeep] = useState<Deep | null>(null);
  const [deepError, setDeepError] = useState<string | null>(null);

  const [qIndex, setQIndex] = useState(0);
  const [answers, setAnswers] = useState<Array<{ question: string; answer: string }>>([]);
  const [adjust, setAdjust] = useState<Adjust | null>(null);
  const [adjustDone, setAdjustDone] = useState(false);

  const [persona, setPersona] = useState<PersonaId>('friend');
  const [lines, setLines] = useState<Partial<Record<PersonaId, string>>>({});
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState<RoundResult | null>(null);
  const [personalBest, setPersonalBest] = useState(false);
  const [vsLast, setVsLast] = useState<number | null>(null); // shown score minus the last roast's, on this device

  // ── Start: from a handed-over shot, a picked file, or the demo ─────────
  const start = useCallback(async (f: File | null) => {
    sessionId.current = crypto.randomUUID();
    setFast(null); setFastFailed(false); setDeep(null); setDeepError(null);
    setQIndex(0); setAnswers([]); setAdjust(null); setAdjustDone(false); setLines({}); setPersona('friend'); setOpen(false); setRound(null);
    setPhase('looking');

    if (demo) {
      setPhotoUrl('/api/roast?demo=photo');
      wait(2000).then(() => { setFast(DEMO.fast); setLines({ friend: DEMO.fast.roastLine }); });
      wait(8000).then(() => setDeep(DEMO.deep));
      return;
    }
    if (!f) return;
    try { f = await normalizePhoto(f); } catch (e) { track('photo_error'); setDeepError((e as Error).message); setPhase('empty'); return; }
    setFile(f);
    setPhotoUrl(URL.createObjectURL(f));
    // Camera settings are read before the resize (the resize strips them)
    let b64: string, exif: Awaited<ReturnType<typeof extractExif>>, thumb: string;
    try { [b64, exif, thumb] = await Promise.all([resizeImageToBase64(f, 1024), extractExif(f), resizeImageToBase64(f, 256)]); }
    catch (e) { setDeepError((e as Error).message); setPhase('empty'); return; }
    base64.current = b64;
    const sid = sessionId.current;

    post<Fast>({ action: 'fast', base64: b64, persona: 'friend', sessionId: sid })
      .then(r => { if (sid !== sessionId.current) return; setFast(r); setLines({ friend: r.roastLine }); })
      .catch(() => { if (sid === sessionId.current) setFastFailed(true); });

    Promise.race([
      post<Deep>({ action: 'deep', base64: b64, exif, thumb, persona: 'friend', sessionId: sid }),
      wait(DEEP_TIMEOUT_MS).then(() => { throw new Error('The Judge is taking too long.'); }),
    ])
      .then(r => { if (sid === sessionId.current) setDeep(r); })
      .catch((e: Error) => { if (sid === sessionId.current) setDeepError(e.message); });
  }, [demo]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (demo) { start(null); return; }
    const handed = takePendingShot('roast');
    if (handed) start(handed);
  }, [demo, start]);

  useEffect(() => () => { if (photoUrl?.startsWith('blob:')) URL.revokeObjectURL(photoUrl); }, [photoUrl]);

  // ── looking → line: type the roast line onto the photo ─────────────────
  const line = lines[persona] ?? fast?.roastLine ?? '';
  useEffect(() => {
    if (phase !== 'looking' || !fast) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPhase('line');
  }, [phase, fast]);

  useEffect(() => {
    if (phase !== 'line') return;
    const words = line.split(' ').length;
    const t = setTimeout(() => withTransition(() => setPhase('lift'), reduced), reduced ? 1200 : words * WORD_MS + 700 + 1100);
    return () => clearTimeout(t);
  }, [phase, line, reduced]);


  // ── lift: questions are optional; answers re-score once the deep result is in ──
  const questions = fast?.questions ?? [];
  const questionsDone = qIndex >= questions.length;

  useEffect(() => {
    if (!deep || !questionsDone || answers.length === 0 || adjustDone) return;
    let live = true;
    const run = demo
      ? wait(800).then(() => DEMO.adjust(answers[0].answer))
      : post<Adjust>({ action: 'adjust', deep, answers, roastLine: fast?.roastLine ?? '', sessionId: sessionId.current });
    run.then(a => { if (live) setAdjust(a); }).catch(() => {}).finally(() => { if (live) setAdjustDone(true); });
    return () => { live = false; };
  }, [deep, questionsDone, answers, adjustDone, demo, fast]);

  // The score shows as soon as the critique is in; an answer (if given) re-scores it first. Questions never block.
  const finalReady = !!deep && (!questionsDone || answers.length === 0 || adjustDone);
  const finalScore = adjust?.score ?? deep?.score ?? null;

  // Fold the round into the stats once, from the final result
  useEffect(() => {
    if (!finalReady || !deep || round || demo) return;
    // Personal best: beats every earlier roast on this device (the first roast sets the bar).
    // The _v2 keys start fresh with the Dec 2026 score lift, so an old raw score is never compared with a lifted one.
    try {
      const prev = Number(localStorage.getItem('unsuck_best_roast_v2'));
      const now = adjust?.score ?? deep.score;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (prev && now > prev) setPersonalBest(true);
      if (!prev || now > prev) localStorage.setItem('unsuck_best_roast_v2', String(now));
      // Compared with your last photo (any change of a tenth or more)
      const last = Number(localStorage.getItem('unsuck_last_roast_v2'));
      if (last && Math.abs(now - last) >= 0.1) setVsLast(Math.round((now - last) * 10) / 10);
      localStorage.setItem('unsuck_last_roast_v2', String(now));
    } catch { /* storage blocked */ }
    setRound(recordRound({
      id: `roast:${sessionId.current}`,
      kind: 'roast',
      scores: deep.skills,
      homework: deep.fixes.map(f => f.fix).slice(0, 3),
    }));
  }, [finalReady, deep, round, demo, adjust]);

  useEffect(() => { if (phase === 'card' && !demo) track('roast_card'); }, [phase, demo]);

  // Auto-advance once the score has landed and nobody is mid-question
  const lifting = phase === 'lift' || (phase === 'looking' && fastFailed && (!!deep || !!deepError));
  useEffect(() => {
    if (!lifting || !finalReady) return;
    // Answered or skipped: move on quickly. Question still open: give them a few seconds to tap it.
    const t = setTimeout(() => withTransition(() => setPhase('card'), reduced), questionsDone ? 2600 : 7000);
    return () => clearTimeout(t);
  }, [lifting, finalReady, reduced, questionsDone]);

  const answer = (a: string | null) => {
    const q = questions[qIndex];
    track(a ? 'roast_answered' : 'roast_skipped');
    if (a && q) setAnswers(x => [...x, { question: q.text, answer: a }]);
    setQIndex(i => (a === null ? questions.length : i + 1)); // Skip ends the questions
  };

  const swapVoice = async () => {
    const next: PersonaId = persona === 'friend' ? 'editor' : 'friend';
    track('voice_switch');
    if (lines[next]) { setPersona(next); return; }
    setVoiceBusy(true);
    try {
      const r = demo
        ? await wait(1600).then(() => ({ roastLine: DEMO.editor, questions: [] }))
        : await post<Fast>({ action: 'fast', base64: base64.current, persona: next, sessionId: sessionId.current });
      setLines(l => ({ ...l, [next]: r.roastLine }));
      setPersona(next);
    } catch { /* keep the current voice */ }
    setVoiceBusy(false);
  };

  const challenge = () => {
    track('roast_to_battle');
    if (file) setPendingShot(file, 'pick');
    router.push('/');
  };

  // ── Views ──────────────────────────────────────────────────────────────
  if (phase === 'empty') {
    return (
      <div className="min-h-dvh flex flex-col px-5 py-5">
        <div className="mb-7 flex items-center gap-1"><BackButton onClick={() => router.push('/')} /><Logo /></div>
        <h1 className="font-body font-black text-[40px] leading-none tracking-tight mb-8">Get roasted.</h1>
        {deepError && <p role="alert" className="font-body text-sm text-danger mb-4 -mt-4">{deepError}</p>}
        <div className="flex justify-center">
          <label className="w-60 h-60 rounded-full bg-ink text-panel flex flex-col items-center justify-center gap-2.5 cursor-pointer touch-manipulation active:opacity-80">
            <input type="file" accept="image/*,.heic,.heif,.avif,.webp,.tif,.tiff" className="sr-only" onChange={e => { const f = e.target.files?.[0]; if (f) start(f); e.target.value = ''; }} />
            <span className="font-body font-black text-[64px] leading-[0.8]" aria-hidden="true">＋</span>
            <span className="font-body font-black text-xs tracking-[0.12em]">ADD YOUR SHOT</span>
          </label>
        </div>
      </div>
    );
  }

  if (phase === 'card' && deep) {
    // A strong photo gets no notes: praise up front, any polish behind a tap
    // Judged on the RAW score: the lift shows more 8s, but "no notes" stays for photos that are genuinely strong
    const noNotes = (deep.rawScore ?? finalScore ?? 0) >= 8 || deep.fixes.length === 0;
    const top = noNotes ? undefined : deep.fixes[0];
    const more = noNotes ? deep.fixes : deep.fixes.slice(1);
    // The path to a higher score: what the first fix would take this photo to (shown only when it moves it)
    const topGain = fixGain(deep, top);
    const topTarget = finalScore !== null && topGain >= 0.2 ? Math.min(10, finalScore + topGain) : null;
    return (
      <div className="min-h-dvh flex flex-col gap-3.5 px-5 py-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1"><BackButton onClick={() => router.push('/')} /><Logo size="sm" /></div>
          <button type="button" onClick={swapVoice} disabled={voiceBusy} aria-busy={voiceBusy}
            className="h-9 px-3.5 rounded-full border border-ink/25 font-body text-xs touch-manipulation disabled:opacity-60">
            Judge: <strong className="font-black">{persona === 'friend' ? 'Friend' : 'Editor'}</strong> {voiceBusy ? '…' : '▾'}
          </button>
        </div>

        <div className="relative" style={{ viewTransitionName: 'roast-photo' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoUrl ?? ''} alt="Your shot" className="w-full max-h-[38dvh] object-cover bg-ink/10" />
          {deep.move && <TargetRing move={deep.move} />}
          <span className="absolute left-3 bottom-3 bg-ink text-panel px-3.5 py-2 flex items-baseline gap-1" style={{ viewTransitionName: 'roast-score' }}>
            <span className="font-body font-black text-[32px] leading-none tabular-nums tracking-tight">{finalScore?.toFixed(1)}</span>
            <span className="font-body font-bold text-[13px] leading-none text-panel/60 ml-0.5">/10</span>
          </span>
        </div>
        {(adjust?.reason || personalBest || vsLast !== null) && (
          <p className={`${eyebrow} text-ink/50 -mt-1.5 flex flex-wrap items-center gap-2`}>
            {personalBest && <span className="bg-blast text-on-blast rounded-full px-2.5 py-1 pop-in">★ Personal best</span>}
            {vsLast !== null && <span className="tabular-nums">{vsLast > 0 ? `▲ +${vsLast.toFixed(1)}` : `▼ ${vsLast.toFixed(1)}`} vs your last photo</span>}
            {adjust?.reason}
          </p>
        )}

        {line && <p className="font-display text-[19px] leading-snug rise-in" style={{ fontWeight: 500, animationDelay: '120ms' }}>{line}</p>}
        {noNotes && (
          <div className="bg-ink/[0.05] rounded-2xl p-4 rise-in" style={{ animationDelay: '220ms' }}>
            <p className="font-body font-black text-[17px]">No notes on this one.</p>
            {deep.praise && <p className="font-display text-[15px] leading-snug text-ink/70 mt-1" style={{ fontWeight: 500 }}>{deep.praise}</p>}
          </div>
        )}
        {!noNotes && deep.praise && <p className="font-body text-[13px] leading-snug text-ink/60 -mt-1.5 rise-in" style={{ animationDelay: '180ms' }}><strong className="text-ink">Working:</strong> {deep.praise}</p>}

        {top && (
          <div className="border-l-[3px] border-blast pl-3 py-0.5 rise-in" style={{ animationDelay: '220ms' }}>
            <p className={`${eyebrow} text-[9px] text-blast mb-1`}>Fix this first{top.concept ? ` · ${top.concept}` : ''} →</p>
            <p className="font-display italic text-sm leading-snug text-ink/65" style={{ fontWeight: 500 }}>{top.fix}</p>
            {topTarget !== null && (
              <p className="font-body text-[13px] text-ink mt-1.5 tabular-nums">
                <strong className="font-black">{finalScore?.toFixed(1)}</strong> now → <strong className="font-black text-blast">about {topTarget.toFixed(1)}</strong> on your next shot with this fix
              </p>
            )}
          </div>
        )}
        {!noNotes && (deep.visuals ?? []).filter(v => v.for === 0).map((v, i) => <div key={`v0${i}`} className="rise-in" style={{ animationDelay: '280ms' }}><VisualCard v={v} photoUrl={photoUrl ?? ''} /></div>)}
        {!noNotes && deep.move && <div className="rise-in" style={{ animationDelay: '320ms' }}><MoveDiagram move={deep.move} photoUrl={photoUrl ?? ''} /></div>}
        {!noNotes && deep.frame && <div className="rise-in" style={{ animationDelay: '420ms' }}><FramingDiagram frame={deep.frame} photoUrl={photoUrl ?? ''} /></div>}

        {open && (
          <div id="more" className="flex flex-col gap-2 font-body text-[13px] leading-snug text-ink/75">
            {more.map((f, i) => { const idx = noNotes ? i : i + 1; return <div key={i} className="flex flex-col gap-2">
              <p><strong>{f.concept || (i === 0 ? 'Then' : 'And')}:</strong> {f.fix}{(() => { const g = fixGain(deep, f); return g >= 0.1 ? <span className="font-black text-blast tabular-nums whitespace-nowrap"> +{g.toFixed(1)}</span> : null; })()}</p>
              {(deep.visuals ?? []).filter(v => v.for === idx).map((v, j) => <VisualCard key={j} v={v} photoUrl={photoUrl ?? ''} />)}
            </div>; })}
            {deep.criteria ? (
              <div className="mt-1 bg-ink/[0.05] rounded-xl p-3 font-body text-xs text-ink/70">
                <p className="font-black text-[10px] tracking-[0.12em] uppercase text-ink/50 mb-1.5">How the score is made</p>
                {(Object.keys(SCORE_WEIGHTS) as (keyof Criteria)[]).map(k => (
                  <p key={k} className="flex justify-between tabular-nums"><span className="capitalize">{k}</span><span>{deep.criteria![k]} × {Math.round(SCORE_WEIGHTS[k] * 100)}%</span></p>
                ))}
                {deep.rawScore !== undefined && deep.rawScore !== deep.score && (
                  <p className="flex justify-between tabular-nums border-t border-ink/15 mt-1.5 pt-1.5"><span>Formula</span><span>{deep.rawScore.toFixed(1)}</span></p>
                )}
                <p className="flex justify-between font-black text-ink border-t border-ink/15 mt-1.5 pt-1.5"><span>Score</span><span>{deep.score.toFixed(1)}{adjust ? ` → ${adjust.score.toFixed(1)} after your answer` : ''}</span></p>
                <p className="text-[11px] text-ink/50 mt-1">Capped at 3.5 above the weakest criterion, so one accident can’t hide.{deep.rawScore !== undefined && deep.rawScore !== deep.score ? ' The score you see is the formula on a gentler scale, most generous at the top; the order of photos never changes.' : ''}{deep.criteria && more.some(f => fixGain(deep, f) >= 0.1) ? ' A fix’s +number is what it would add if it lifts its criterion by 2.' : ''}</p>
              </div>
            ) : (
              <p className="text-ink/55">{(Object.keys(SKILL_LABELS) as (keyof SkillScores)[]).map(k => `${SKILL_LABELS[k]} ${deep.skills[k]}`).join(' · ')}</p>
            )}
          </div>
        )}
        <button type="button" onClick={() => { if (!open) track('more_fixes'); setOpen(o => !o); }} aria-expanded={open} aria-controls="more"
          className="self-start min-h-11 px-4 rounded-full border-2 border-ink/20 bg-ink/[0.04] flex items-center gap-2 font-body font-black text-[13px] text-ink touch-manipulation">
          {open ? 'Show less' : noNotes ? (more.length ? 'One tiny polish + the score' : 'How the score is made') : `${more.length ? `${more.length} more fix${more.length > 1 ? 'es' : ''} + ` : ''}the score`}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform .3s' }}><path d="M6 9l6 6 6-6" /></svg>
        </button>

        {round && <StatsDeltaChip before={round.before} after={round.after} />}

        <div className="flex-1" />
        <button type="button" onClick={challenge} className={btnPrimary}>Challenge a friend with it →</button>
        <button type="button" onClick={() => (demo ? start(null) : router.push('/'))} className={btnSecondary}>{demo ? 'Replay the demo' : 'Roast another'}</button>
        <p className="font-body text-[11px] text-ink/40 text-center -mt-1">We keep your photo and its roast to make the Judge better. Never shown to anyone else.</p>
      </div>
    );
  }

  // No roast line came back: go straight to the score once the deep result is in
  const lifted = phase === 'lift' || (phase === 'looking' && fastFailed && (!!deep || !!deepError));

  const q = questions[qIndex];

  return (
    <div className="min-h-dvh flex flex-col px-5 py-5 overflow-hidden">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-1"><BackButton onClick={() => router.push('/')} /><Logo size="sm" /></div>
        <span className={`${eyebrow} text-ink/45`}>{demo ? 'Demo' : 'Roast'}</span>
      </div>

      {/* The photo: full height while the Judge looks and writes, then it lifts to make room */}
      <div className={`relative overflow-hidden bg-ink/10 ${lifted ? 'h-[44dvh]' : 'h-[66dvh]'}`} style={{ viewTransitionName: 'roast-photo' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photoUrl && <img src={photoUrl} alt="Your shot" className="absolute inset-0 w-full h-full object-cover" />}

        {phase === 'looking' && <ScanOverlay />}

        {(phase === 'line' || lifted) && line && (
          <div className="absolute inset-x-0 bottom-0 p-4 pt-16 bg-gradient-to-t from-scrim/85 via-scrim/50 to-transparent">
            <p className="font-display text-on-scrim text-[20px] leading-snug" style={{ fontWeight: 500 }} aria-live="polite">
              {lifted || reduced ? line : <BlurWords text={line} />}
            </p>
          </div>
        )}
      </div>

      {/* Below the lifted photo: the score calculating, and the questions */}
      {lifted && <div className="flex flex-col gap-4 pt-5">
        <div className="flex items-center gap-4">
          <div className="min-w-[84px] h-[84px] px-3.5 shrink-0 bg-ink text-panel flex items-center justify-center gap-1 rise-in" style={{ viewTransitionName: 'roast-score' }}>
            {finalReady && finalScore !== null ? (
              <span className="flex items-baseline pop-in"><span className="font-body font-black text-[34px] leading-none tabular-nums tracking-tight">{finalScore?.toFixed(1)}</span><span className="font-body font-bold text-[13px] leading-none text-panel/60 ml-0.5">/10</span></span>
            ) : (
              <span className="font-body font-black text-[40px] leading-none text-panel/30 animate-pulse" aria-hidden="true">?</span>
            )}
          </div>
          <div className="flex-1 min-w-0 rise-in" style={{ animationDelay: '80ms' }}>
            <p className={`${eyebrow} text-ink/45 mb-1`}>Your score</p>
            {deepError ? (
              <p className="font-body text-sm text-danger" role="alert">{deepError}</p>
            ) : finalReady ? (
              <p className="font-body font-black text-[15px] leading-snug" role="status">{adjust?.reason || 'The Judge has spoken.'}</p>
            ) : (
              <>
                <p className="font-body text-sm text-ink/60" role="status">{answers.length && deep ? 'Weighing your answer…' : 'Calculating…'}</p>
                {!reduced && <div className="mt-2 h-1 bg-ink/10 overflow-hidden"><div className="h-full w-1/3 bg-blast animate-[slide_1.2s_ease-in-out_infinite]" /></div>}
              </>
            )}
          </div>
        </div>

        {q && !questionsDone && !deepError && (
          <div key={qIndex} className="bg-card rounded-2xl p-4 flex flex-col gap-3 rise-in" style={{ animationDelay: '160ms' }}>
            <p className="font-body font-black text-[15px] leading-snug">{q.text}</p>
            <div className="flex flex-wrap gap-2">
              {q.options.map(o => (
                <button key={o} type="button" onClick={() => answer(o)}
                  className="min-h-11 px-4 rounded-full border border-ink/30 font-body text-[13px] font-bold touch-manipulation active:bg-ink active:text-panel">
                  {o}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => answer(null)} className="self-start min-h-11 font-body text-[13px] text-ink/50 touch-manipulation">Skip</button>
          </div>
        )}

        {deepError ? (
          <button type="button" onClick={() => start(file)} className={btnPrimary}>Try again</button>
        ) : finalReady ? (
          <button type="button" onClick={() => withTransition(() => setPhase('card'), reduced)} className={`${btnPrimary} rise-in`}>See what went wrong →</button>
        ) : null}
      </div>}
    </div>
  );
}

export default function RoastPage() {
  return (
    <Suspense fallback={null}>
      <RoastInner />
    </Suspense>
  );
}
