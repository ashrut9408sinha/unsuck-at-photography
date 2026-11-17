'use client';

import { useEffect, useRef, useState } from 'react';
import { track, deviceHeaders } from '@/lib/track';
import ScanOverlay from '@/components/roast/ScanOverlay';
import MoveDiagram from '@/components/roast/MoveDiagram';
import FramingDiagram from '@/components/roast/FramingDiagram';
import VisualCard from '@/components/roast/VisualCard';
import { resizeImageToBase64 } from '@/lib/colorAnalysis';
import { extractExif } from '@/lib/exif';
import type { RoastFrame, RoastMove, RoastVisual } from '@/lib/claude';

// "While you wait": your own shot goes through the Judge automatically as soon as the challenge is out.
// The result is kept on the phone per battle, so a reload never pays for it twice, and it stays reviewable after the verdict.

interface Fast { roastLine: string }
interface Deep { visuals?: RoastVisual[]; score: number; praise?: string; fixes: Array<{ concept?: string; fix: string }>; move?: RoastMove; frame?: RoastFrame }
export interface StoredRoast { line?: string; deep?: Deep; at: number }

const key = (id: string) => `unsuck_battle_roast_${id}`;
export function readBattleRoast(id: string): StoredRoast | null {
  try { const s = localStorage.getItem(key(id)); return s ? JSON.parse(s) : null; } catch { return null; }
}

async function post<T>(body: object): Promise<T> {
  const r = await fetch('/api/roast', { method: 'POST', headers: { 'Content-Type': 'application/json', ...deviceHeaders() }, body: JSON.stringify(body) });
  const d = await r.json(); if (!r.ok) throw new Error(d.error || 'The Judge tripped up.'); return d as T;
}

// Runs the roast once per battle. getFile returns the original shot (or the stored copy after a reload).
export function useBattleRoast(battleId: string, enabled: boolean, getFile: () => Promise<File | null>) {
  const [state, setState] = useState<StoredRoast | null>(null);
  const [status, setStatus] = useState<'idle' | 'looking' | 'done' | 'error'>('idle');
  const started = useRef(false);
  useEffect(() => {
    const saved = readBattleRoast(battleId);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved?.deep) { setState(saved); setStatus('done'); return; }
    if (!enabled || started.current) return;
    started.current = true; setStatus('looking');
    (async () => {
      const f = await getFile(); if (!f) { setStatus('error'); return; }
      // The stored battle photo is already small: send its exact bytes (re-encoding would change the fingerprint)
      const raw = await new Promise<string>((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] ?? ''); fr.onerror = rej; fr.readAsDataURL(f); });
      const [thumb, exif] = await Promise.all([resizeImageToBase64(f, 256), extractExif(f)]);
      const b64 = raw;
      const sid = `battle-${battleId}`;
      const save = (s: StoredRoast) => { setState(s); try { localStorage.setItem(key(battleId), JSON.stringify(s)); } catch { /* full */ } };
      let cur: StoredRoast = { at: Date.now() };
      post<Fast>({ action: 'fast', base64: b64, persona: 'friend', sessionId: sid }).then(r => { cur = { ...cur, line: r.roastLine }; save(cur); }).catch(() => {});
      try {
        const deep = await post<Deep>({ action: 'deep', base64: b64, exif, thumb, persona: 'friend', sessionId: sid });
        cur = { ...cur, deep }; save(cur); setStatus('done');
      } catch { setStatus('error'); }
    })().catch(() => setStatus('error'));
  }, [battleId, enabled, getFile]);
  return { roast: state, status };
}

// Compact card: line + score + top fix, the rest behind a tap.
export function BattleRoastPanel({ photoUrl, roast, status, title = 'While you wait: the Judge on your shot' }: { photoUrl: string; roast: StoredRoast | null; status: string; title?: string }) {
  const [open, setOpen] = useState(false);
  const deep = roast?.deep; const top = deep?.fixes?.[0];
  return (
    <div className="bg-ink/[0.05] rounded-2xl p-3.5 flex flex-col gap-3 rise-in">
      <p className="font-body font-black text-[10px] tracking-[0.12em] uppercase text-ink/50">{title}</p>
      <div className="flex gap-3 items-start">
        <div className="relative w-20 h-20 shrink-0 overflow-hidden bg-ink/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoUrl} alt="Your shot" className="absolute inset-0 w-full h-full object-cover" />
          {!deep && status === 'looking' && <ScanOverlay caption={false} />}
          {deep && <span className="absolute left-1 bottom-1 bg-ink text-panel px-1.5 py-0.5 font-body font-black text-sm tabular-nums pop-in">{deep.score.toFixed(1)}</span>}
        </div>
        <div className="min-w-0 flex-1">
          {roast?.line ? <p className="font-display text-[15px] leading-snug" style={{ fontWeight: 500 }}>{roast.line}</p>
            : status === 'error' ? <p className="font-body text-[13px] text-ink/55">The Judge couldn’t look at this one. Your battle still counts.</p>
            : <p className="font-body text-[13px] text-ink/55" role="status">The Judge is looking at your shot…</p>}
          {top && <p className="font-body text-[12.5px] leading-snug text-ink/70 mt-1.5"><strong className="text-blast">{top.concept ? `${top.concept}: ` : 'Fix: '}</strong>{top.fix}</p>}
          {deep && !top && deep.praise && <p className="font-body text-[12.5px] leading-snug text-ink/70 mt-1.5"><strong>No notes.</strong> {deep.praise}</p>}
        </div>
      </div>
      {deep && (
        <>
          {open && (
            <div className="flex flex-col gap-2.5">
              {deep.praise && top && <p className="font-body text-[13px] text-ink/65"><strong className="text-ink">Working:</strong> {deep.praise}</p>}
              {deep.fixes.slice(1).map((f, i) => <p key={i} className="font-body text-[13px] text-ink/70"><strong className="text-ink">{f.concept || 'And'}:</strong> {f.fix}</p>)}
              {(deep.visuals ?? []).map((v, i) => <VisualCard key={i} v={v} photoUrl={photoUrl} />)}
              {deep.move && <MoveDiagram move={deep.move} photoUrl={photoUrl} />}
              {deep.frame && <FramingDiagram frame={deep.frame} photoUrl={photoUrl} />}
            </div>
          )}
          <button type="button" onClick={() => { if (!open) track('wait_roast_open'); setOpen(o => !o); }} aria-expanded={open}
            className="self-start min-h-10 px-4 rounded-full border-2 border-ink/20 bg-ink/[0.04] font-body font-black text-[12.5px] touch-manipulation">
            {open ? 'Show less' : 'See the full roast'}
          </button>
        </>
      )}
    </div>
  );
}
