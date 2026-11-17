'use client';

import { Suspense, useEffect, useState, useCallback, useRef } from 'react';
import { track, deviceHeaders } from '@/lib/track';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { BattleVerdict, BattleMetric, PersonaId } from '@/types';
import { resizeImageToBase64 } from '@/lib/colorAnalysis';
import { normalizePhoto } from '@/lib/photoFile';
import VersusCard from '@/components/battle/VersusCard';
import ScanOverlay from '@/components/roast/ScanOverlay';
import { useBattleRoast, BattleRoastPanel } from '@/components/roast/BattleRoast';
import { Logo, METRIC_LABELS, btnPrimary, eyebrow, BackButton } from '@/components/ui/kit';
import { recordRound, scoresForSlot, RoundResult } from '@/lib/storage';
import { addMyBattle, getName, myRoleIn, setName as saveName } from '@/lib/me';

interface PublicBattle {
  id: string;
  photoAUrl: string;
  photoBUrl?: string;
  ownerName?: string;
  opponentName?: string;
  metric: BattleMetric;
  persona: PersonaId;
  verdictJson?: string;
  createdAt: number;
  resolvedAt?: number;
  scores?: { A?: number; B?: number };
  criteria?: { A?: Record<string, number>; B?: Record<string, number> };
}

// A = started it, B = answered it, null = someone opening a shared link
type Role = 'A' | 'B' | null;

function LoadingView({ text = 'Loading…' }: { text?: string }) {
  return (
    <div className="min-h-dvh flex items-center justify-center">
      <div className="text-center space-y-3">
        <div className="w-3 h-3 rounded-full bg-blast mx-auto animate-pulse" />
        <p className={`${eyebrow} text-xs text-ink/40`}>{text}</p>
      </div>
    </div>
  );
}

async function shareOrCopy(data: { title: string; text: string; url: string }): Promise<'shared' | 'copied' | 'cancelled'> {
  if (navigator.share) {
    try { await navigator.share(data); return 'shared'; } catch { return 'cancelled'; }
  }
  try { await navigator.clipboard.writeText(`${data.text} ${data.url}`); return 'copied'; } catch { return 'cancelled'; }
}

function BattlePageInner() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const ownerParam = searchParams.get('owner') === 'true';

  const [role, setRole] = useState<Role | undefined>(undefined);
  const [battle, setBattle] = useState<PublicBattle | null>(null);
  const [verdict, setVerdict] = useState<BattleVerdict | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [sent, setSent] = useState(searchParams.get('sent') === '1');
  const [round, setRound] = useState<RoundResult | null>(null);
  const [name, setName] = useState('');
  const [myShotUrl, setMyShotUrl] = useState<string | null>(null);

  // Role and name live in localStorage — read them after mount
  useEffect(() => {
    const known = myRoleIn(id);
    setRole(ownerParam ? 'A' : known);
    setName(getName());
  }, [id, ownerParam]);

  // Fold this battle into a player's stats. Spectators never count; repeats are ignored.
  const recordMine = useCallback((v: BattleVerdict, slot: 'A' | 'B') => {
    const fix = slot === 'A' ? v.fixA : v.fixB;
    setRound(recordRound({
      id: `battle:${id}:${slot}`,
      kind: 'battle',
      scores: scoresForSlot(v, slot),
      homework: fix ? [fix] : [],
    }));
  }, [id]);

  const fetchBattle = useCallback(async (): Promise<PublicBattle | null> => {
    try {
      const r = await fetch(`/api/battle?id=${id}`);
      if (!r.ok) { setError('This battle expired or never existed.'); return null; }
      const data: PublicBattle = await r.json();
      setBattle(data);
      if (data.verdictJson) setVerdict(JSON.parse(data.verdictJson));
      return data;
    } catch {
      setError('Couldn’t load this battle.');
      return null;
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchBattle(); }, [fetchBattle]);

  // Analytics: a friend opening the link, and anyone seeing a verdict (once per page view)
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (!battle || role === undefined) return;
    const k = verdict && battle.photoBUrl ? 'verdict_view' : role === null ? 'friend_open' : null;
    if (k && seen.current !== k) { seen.current = k; track(k); }
  }, [battle, verdict, role]);

  // A player who sees the verdict gets it folded into their stats (idempotent per battle + slot)
  useEffect(() => {
    if (verdict && (role === 'A' || role === 'B')) recordMine(verdict, role);
  }, [verdict, role, recordMine]);

  // The challenger's own shot goes through the Judge automatically while they wait (no extra tap)
  // Scores the exact stored battle photo, so the wait screen and the verdict judge the same bytes (one score)
  const getMyShot = useCallback(async (): Promise<File | null> => {
    if (!battle?.photoAUrl) return null;
    try { const blob = await (await fetch(battle.photoAUrl)).blob(); return new File([blob], 'your-shot.jpg', { type: blob.type || 'image/jpeg' }); } catch { return null; }
  }, [battle?.photoAUrl]);
  const { roast: myRoast, status: myRoastStatus } = useBattleRoast(id, role === 'A' && !!battle && !battle.verdictJson, getMyShot);

  // Verdict in, scores still coming (the shared scorer runs just after): poll briefly until both land
  useEffect(() => {
    if (!battle?.verdictJson || (battle.scores?.A !== undefined && battle.scores?.B !== undefined)) return;
    let n = 0; const t = setInterval(() => { if (++n > 20) clearInterval(t); else fetchBattle(); }, 2500);
    return () => clearInterval(t);
  }, [battle?.verdictJson, battle?.scores?.A, battle?.scores?.B, fetchBattle]);

  // Owner waiting: poll every 5s until the friend plays
  useEffect(() => {
    if (role !== 'A' || !battle || battle.verdictJson) return;
    const t = setInterval(() => { fetchBattle(); }, 5000);
    return () => clearInterval(t);
  }, [role, battle, fetchBattle]);

  const handleOpponentUpload = useCallback(async (raw: File) => {
    if (submitting || !battle) return;
    let file: File;
    try { file = await normalizePhoto(raw); } catch (e) { track('photo_error'); setSubmitError((e as Error).message); return; }
    setSubmitting(true);
    setMyShotUrl(URL.createObjectURL(file));
    setSubmitError(null);
    const myName = name.trim();
    if (myName) saveName(myName);
    try {
      const base64 = await resizeImageToBase64(file, 768);
      const r = await fetch('/api/battle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...deviceHeaders() },
        body: JSON.stringify({ action: 'respond', id, base64, name: myName, sessionId: crypto.randomUUID() }),
      });
      const data = await r.json();
      if (data.verdict) {
        addMyBattle({ id, role: 'B', metric: battle.metric, createdAt: Date.now() });
        track('friend_played');
        setRole('B');
        await fetchBattle();
      } else {
        // Stay here so they can retry with the same or another photo
        setSubmitError(data.error || 'The Judge tripped up. Try again.');
      }
    } catch (e) {
      setSubmitError((e as Error).message?.includes('format') ? (e as Error).message : 'Couldn’t send your photo. Try again.');
    }
    setSubmitting(false);
  }, [id, battle, name, submitting, fetchBattle]);


  if (loading || role === undefined) return <LoadingView />;

  if (error || !battle) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center px-5 gap-4">
        <span className="w-3 h-3 rounded-full bg-ink" />
        <p className="font-body font-black text-lg text-center">{error || 'Battle not found'}</p>
        <button onClick={() => router.push('/')} className="font-body font-black text-sm text-ink/50 underline min-h-11 touch-manipulation">
          Start your own
        </button>
      </div>
    );
  }

  const metricLabel = METRIC_LABELS[battle.metric];
  const ownerName = battle.ownerName || 'Your friend';
  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/battle/${id}` : '';

  // ── Verdict ──────────────────────────────────────────────────────
  if (verdict && battle.photoBUrl) {
    const winnerSlot = verdict.winner;
    const labelA = role === 'A' ? 'You' : battle.ownerName || 'Challenger';
    const labelB = role === 'B' ? 'You' : battle.opponentName || 'Friend';
    const winnerLabel = winnerSlot === 'A' ? labelA : labelB;
    const headline = winnerLabel === 'You' ? 'You win' : `${winnerLabel} wins`;
    const winnerPublic = winnerSlot === 'A' ? (battle.ownerName || 'The challenger') : (battle.opponentName || 'The friend');

    const share = async () => {
      track('share_result');
      const r = await shareOrCopy({
        title: `${metricLabel} battle`,
        text: `${winnerPublic} won the ${metricLabel.toLowerCase()} battle. See why:`,
        url: shareUrl,
      });
      if (r === 'copied') { setShareNote('Link copied'); setTimeout(() => setShareNote(null), 2000); }
    };

    return (
      <>
        <VersusCard
          photoAUrl={battle.photoAUrl}
          photoBUrl={battle.photoBUrl}
          verdict={verdict}
          metric={battle.metric}
          labelA={labelA}
          labelB={labelB}
          mine={role}
          headline={headline}
          round={role ? round : null}
          onBack={() => router.push('/')}
          scores={battle.scores ?? {}}
          criteria={battle.criteria}
          extra={role === 'A' && myRoast?.deep ? <BattleRoastPanel photoUrl={battle.photoAUrl} roast={myRoast} status="done" title="Your roast (while you waited)" /> : undefined}
          primary={role
            ? { label: shareNote ?? 'Share result →', onClick: share }
            : { label: 'Start your own battle →', onClick: () => router.push('/') }}
          secondary={role
            ? { label: role === 'A' ? 'Rematch' : `Challenge ${battle.ownerName || 'them'} back`, onClick: () => { track('rematch'); router.push('/'); } }
            : undefined}
        />
      </>
    );
  }

  // ── Challenge out: now send it ───────────────────────────────────
  if (role === 'A') {
    const send = async () => {
      const who = battle.ownerName ? `${battle.ownerName} thinks` : 'I think';
      const r = await shareOrCopy({
        title: `${metricLabel} battle`,
        text: `${who} this beats yours. ${metricLabel} battle, add your shot:`,
        url: shareUrl,
      });
      if (r !== 'cancelled') setSent(true);
      if (r === 'copied') { setShareNote('Link copied'); setTimeout(() => setShareNote(null), 2000); }
    };

    return (
      <div className="min-h-dvh flex flex-col px-5 py-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-1"><BackButton onClick={() => router.push('/')} /><Logo /></div>
          <span className={`${eyebrow} text-ink/45`}>{metricLabel} battle</span>
        </div>

        <h1 className="font-body font-black text-[40px] leading-none tracking-tight mb-5">Now send it.</h1>

        <div className="grid grid-cols-2 gap-3 mb-5">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={battle.photoAUrl} alt="Your shot" className="w-full aspect-[3/4] object-cover bg-ink/10" />
            <p className={`${eyebrow} text-blast mt-1.5`}>You</p>
          </div>
          <div>
            <div className="relative aspect-[3/4] bg-ink/[0.06] flex items-center justify-center text-center px-3">
              <div className="absolute inset-0 scan-corners dark" aria-hidden="true" />
              <span className="font-body font-black text-[11px] tracking-[0.12em] uppercase text-ink/45 motion-safe:animate-pulse">Waiting for<br />their shot</span>
            </div>
            <p className={`${eyebrow} text-ink/40 mt-1.5`}>Your friend</p>
          </div>
        </div>

        <button type="button" onClick={send} className={btnPrimary}>
          {shareNote ?? (sent ? 'Sent. Send to another →' : 'Send to a friend →')}
        </button>
        <p className="font-body text-xs text-ink/50 text-center mt-2.5 break-all">{shareUrl.replace(/^https?:\/\//, '')}</p>

        <div className="flex-1 min-h-8" />

        <BattleRoastPanel photoUrl={battle.photoAUrl} roast={myRoast} status={myRoastStatus} />
        <p className="font-body text-xs text-ink/45 mt-3">It stays on your home screen until they play. This screen turns into the result the moment they do.</p>
      </div>
    );
  }

  // ── Friend just added their shot: the Judge looks at both ────────
  if (submitting && myShotUrl) {
    return (
      <div className="min-h-dvh flex flex-col px-5 py-5">
        <div className="flex items-center justify-between mb-4">
          <Logo />
          <span className={`${eyebrow} text-ink/45`}>{metricLabel} battle</span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {[{ url: battle.photoAUrl, label: ownerName }, { url: myShotUrl, label: 'You' }].map((x, i) => (
            <div key={i} className="min-w-0 rise-in" style={{ animationDelay: `${i * 90}ms` }}>
              <div className="relative aspect-[3/4] overflow-hidden bg-ink/10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={x.url} alt={x.label} className="absolute inset-0 w-full h-full object-cover" />
                <ScanOverlay caption={false} />
              </div>
              <p className={`${eyebrow} mt-1.5 ${i ? 'text-blast' : 'text-ink/45'} truncate`}>{x.label}</p>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3 mt-6" role="status">
          <span className="w-2.5 h-2.5 rounded-full bg-blast motion-safe:animate-pulse" aria-hidden="true" />
          <p className="font-body font-black text-[15px]">The Judge is looking at both…</p>
        </div>
        <p className="font-body text-[13px] text-ink/55 mt-1">One winner. No take-backs.</p>
      </div>
    );
  }

  // ── Friend opens the link ────────────────────────────────────────
  return (
    <div className="min-h-dvh flex flex-col px-5 py-5">
      <div className="mb-4"><Logo /></div>

      <p className={`${eyebrow} text-[11px] text-blast mb-1`}>● {metricLabel} battle</p>
      <h1 className="font-body font-black leading-none tracking-tight mb-4" style={{ fontSize: 'clamp(32px, 10vw, 40px)' }}>
        {ownerName} thinks<br />this beats yours.
      </h1>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={battle.photoAUrl} alt={`${ownerName}’s shot`} className="w-full max-h-[38dvh] object-cover bg-ink/10 mb-5" />

      <label className="flex flex-col gap-1.5 mb-4">
        <span className={`${eyebrow} text-[11px] text-ink/45`}>Your name</span>
        <input
          value={name}
          onChange={e => setName(e.target.value)}
          maxLength={24}
          autoComplete="given-name"
          placeholder={battle.ownerName ? `So ${battle.ownerName} knows who won` : 'So they know who won'}
          className="h-12 rounded-full border border-ink/25 bg-transparent px-[18px] font-body text-sm text-ink placeholder:text-ink/40 outline-none focus:border-ink/60"
        />
      </label>

      <div className="flex-1 min-h-4" />

      {submitError && !submitting && <p role="alert" className="font-body text-xs text-danger text-center mb-2">{submitError}</p>}

      <label className={`${btnPrimary} cursor-pointer ${submitting ? 'opacity-60 pointer-events-none' : ''}`} aria-busy={submitting}>
        <input
          type="file"
          accept="image/*,.heic,.heif,.avif,.webp,.tif,.tiff"
          className="sr-only"
          disabled={submitting}
          onChange={e => { const f = e.target.files?.[0]; if (f) handleOpponentUpload(f); e.target.value = ''; }}
        />
        {submitting ? 'The Judge is looking…' : <><span aria-hidden="true">＋</span> Add your shot</>}
      </label>
      <p className="font-body text-xs text-ink/50 text-center mt-2.5">The Judge picks one. No take-backs.</p>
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
