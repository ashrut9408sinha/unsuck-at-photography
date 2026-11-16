'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { forgetMyBattle, getMyBattles, MyBattle } from '@/lib/me';
import { METRIC_LABELS, eyebrow } from '@/components/ui/kit';

interface Row extends MyBattle {
  resolved: boolean;
  otherName?: string;
  at: number;
}

function ago(ts: number): string {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

// Home's list: results that came in, and challenges still out. Expired battles drop off.
export default function YourBattles() {
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    const mine = getMyBattles().slice(0, 6);
    if (mine.length === 0) return; // nothing to show
    let live = true;
    Promise.all(mine.map(async (b): Promise<Row | null> => {
      try {
        const r = await fetch(`/api/battle?id=${b.id}`);
        if (r.status === 404) { forgetMyBattle(b.id); return null; }
        if (!r.ok) return { ...b, resolved: false, at: b.createdAt };
        const data = await r.json();
        return {
          ...b,
          resolved: !!data.verdictJson,
          otherName: b.role === 'A' ? data.opponentName : data.ownerName,
          at: data.resolvedAt ?? data.createdAt ?? b.createdAt,
        };
      } catch {
        return { ...b, resolved: false, at: b.createdAt };
      }
    })).then(list => { if (live) setRows(list.filter((x): x is Row => !!x)); });
    return () => { live = false; };
  }, []);

  if (!rows || rows.length === 0) return null;

  return (
    <div className="border-t-2 border-dotted border-ink/35 pt-3.5 flex flex-col gap-2.5">
      <p className={`${eyebrow} text-[11px] text-ink/45`}>Your battles</p>
      {rows.map(b => {
        const href = `/battle/${b.id}${b.role === 'A' ? '?owner=true' : ''}`;
        const sub = b.resolved
          ? `${b.role === 'A' ? (b.otherName || 'Your friend') + ' played' : 'You played'} · ${ago(b.at)}`
          : `Sent ${ago(b.at)}`;
        return (
          <Link key={b.id} href={href} className="flex items-center gap-3 min-h-14 touch-manipulation active:opacity-70">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/battle?id=${b.id}&slot=${b.role}`} alt="" className="w-11 h-11 object-cover bg-ink/15 shrink-0" />
            <span className="flex-1 min-w-0 flex flex-col gap-0.5">
              <span className="font-body font-black text-sm truncate">{METRIC_LABELS[b.metric] ?? 'Photo'} battle</span>
              <span className="font-body text-xs text-ink/55 truncate">{sub}</span>
            </span>
            {b.resolved ? (
              <span className="shrink-0 bg-blast text-on-blast rounded-full px-3 py-1.5 font-body font-black text-[11px] tracking-wide uppercase">Result in →</span>
            ) : (
              <span className="shrink-0 border border-ink/25 rounded-full px-3 py-[5px] font-body font-black text-[11px] tracking-wide uppercase text-ink/55">Waiting</span>
            )}
          </Link>
        );
      })}
    </div>
  );
}
