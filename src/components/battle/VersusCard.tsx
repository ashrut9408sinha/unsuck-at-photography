'use client';

import { useState } from 'react';
import { BattleVerdict, BattleMetric, MatchMode } from '@/types';
import { RoundResult } from '@/lib/storage';
import { roundScore, ROUND_LABEL } from '@/lib/judging';
import { METRIC_LABELS, SKILL_LABELS, StatsDeltaChip, btnPrimary, btnSecondary, eyebrow, Logo, BackButton } from '@/components/ui/kit';

interface Action {
  label: string;
  onClick: () => void;
  busy?: boolean;
}

interface VersusCardProps {
  photoAUrl: string;
  photoBUrl: string;
  verdict: BattleVerdict;
  metric: BattleMetric;
  mode?: MatchMode;
  // Names under each photo: "You" / "Riya", or "Shot 1" / "Shot 2"
  labelA: string;
  labelB: string;
  // Which side is the viewer's (highlighted label); null for a spectator
  mine: 'A' | 'B' | null;
  // The big line: "You win", "Riya wins", "Shot 1"
  headline: string;
  kicker?: string;
  fix?: { label: string; text: string };
  round?: RoundResult | null;
  primary: Action;
  secondary?: Action;
  onBack?: () => void;
  // Overall photo scores from the shared scorer; undefined = still scoring, null = hide the strip (compare)
  scores?: { A?: number; B?: number } | null;
  criteria?: { A?: Record<string, number>; B?: Record<string, number> };
  // Shown above the buttons (e.g. "Your roast" in a battle)
  extra?: React.ReactNode;
}

const DIMS = Object.keys(SKILL_LABELS) as (keyof typeof SKILL_LABELS)[];

// One punchline per screen: winner, one reason, the stats chip. The breakdown waits behind a tap.
export default function VersusCard({
  photoAUrl, photoBUrl, verdict, metric, mode = 'battle', labelA, labelB, mine, headline, kicker, fix, round, primary, secondary, onBack, extra, scores, criteria,
}: VersusCardProps) {
  const [open, setOpen] = useState(false);
  const isCompare = mode === 'compare';
  const scoreA = scores?.A, scoreB = scores?.B;
  const ready = scoreA !== undefined && scoreB !== undefined;
  // Breakdown: the same six criteria as roasts when scored, else the judge's five skills
  const rows: Array<[string, number, number]> = criteria?.A && criteria?.B
    ? Object.keys(criteria.A).map(k => [k, criteria.A![k], criteria.B![k] ?? 0])
    : DIMS.map(d => [SKILL_LABELS[d], ...(verdict.microScores[d] ?? [5, 5])] as [string, number, number]);

  const sides = [
    { slot: 'A' as const, url: photoAUrl, label: labelA, roast: verdict.roastA },
    { slot: 'B' as const, url: photoBUrl, label: labelB, roast: verdict.roastB },
  ];

  return (
    <div className="min-h-dvh flex flex-col gap-3.5 px-5 py-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1">{onBack && <BackButton onClick={onBack} />}<Logo size="sm" /></div>
        <span className={`${eyebrow} text-ink/45`}>{METRIC_LABELS[metric]} {isCompare ? 'compare' : 'battle'}</span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {sides.map(({ slot, url, label, roast }) => {
          const won = verdict.winner === slot;
          return (
            <div key={slot} className="min-w-0">
              <div className={`relative aspect-[3/4] overflow-hidden bg-ink/10 ${isCompare && !won ? 'opacity-80' : ''}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={label} className="w-full h-full object-cover" crossOrigin="anonymous" />
                {won && (
                  <span className="absolute top-2 right-2 w-7 h-7 rounded-full bg-blast text-on-blast border-2 border-ink flex items-center justify-center font-body font-black text-[11px]" aria-label="Winner">★</span>
                )}
              </div>
              <p className={`${eyebrow} mt-1.5 ${won || mine === slot ? 'text-blast' : 'text-ink/45'} truncate`}>{label}</p>
              {!isCompare && roast && (
                <p className="font-body text-[11px] italic leading-snug text-ink/55 mt-0.5">{roast}</p>
              )}
            </div>
          );
        })}
      </div>

      {/* X vs Y: the round's score big (it decides the winner), the overall photo score small under it */}
      {scores !== null && (() => {
        const big = (slot: 'A' | 'B') => { const o = slot === 'A' ? scoreA : scoreB; if (o === undefined) return undefined; return isCompare ? o : roundScore(metric, o, slot === 'A' ? criteria?.A : criteria?.B) ?? o; };
        const roundLabel = isCompare ? 'Overall' : metric === 'goofy' ? 'Overall' : ROUND_LABEL[metric];
        return <>
          <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-3 -mt-1" aria-label={ready ? `${roundLabel}: ${labelA} ${big('A')}, ${labelB} ${big('B')}` : 'Scoring both photos'}>
            {(['A', 'B'] as const).map((slot, i) => {
              const b = big(slot), o = slot === 'A' ? scoreA : scoreB, won = verdict.winner === slot;
              return <div key={`${slot}${b ?? ''}`} className={`flex flex-col ${i ? 'items-end col-start-3' : 'items-start'} ${b !== undefined ? 'pop-in' : ''}`} style={{ animationDelay: `${i * 120}ms` }}>
                <span className="flex items-baseline gap-1">
                  <span className={`font-body font-black text-[38px] leading-none tabular-nums tracking-tight ${b === undefined ? 'text-ink/20 animate-pulse' : won ? 'text-blast' : 'text-ink/45'}`}>{b === undefined ? '–.–' : b.toFixed(1)}</span>
                  <span className="font-body font-bold text-xs text-ink/40">/10</span>
                </span>
                {!isCompare && metric !== 'goofy' && o !== undefined && <span className="font-body text-[12px] text-ink/55 mt-1">Overall <b className="tabular-nums">{o.toFixed(1)}</b></span>}
              </div>;
            })}
            <span className="col-start-2 row-start-1 flex flex-col items-center pt-2">
              <span className="font-body font-black text-[11px] tracking-[0.12em] uppercase text-blast">{roundLabel}</span>
              <span className="font-body font-black text-[10px] tracking-[0.12em] uppercase text-ink/35">vs</span>
            </span>
          </div>
          <p className="font-body text-[11px] text-ink/50 text-center -mt-1.5" role="status">
            {!ready ? 'Scoring both photos…'
              : isCompare ? 'Overall photo score'
              : metric === 'goofy' ? 'Overall photo score · goofiness is judged by eye'
              : `Big: ${ROUND_LABEL[metric]} score, which decides this round · small: overall photo score`}
          </p>
        </>;
      })()}

      <div className="py-2.5 text-center border-y-2 border-dotted border-ink/35">
        {kicker && <p className={`${eyebrow} text-blast mb-0.5`}>{kicker}</p>}
        <p className="font-body font-black text-[26px] uppercase tracking-tight leading-tight">{headline}</p>
      </div>

      <p className="font-display text-[17px] leading-snug" style={{ fontWeight: 500 }}>{verdict.verdict}</p>

      {fix?.text && (
        <div className="border-l-[3px] border-blast pl-3 py-0.5">
          <p className={`${eyebrow} text-[9px] text-blast mb-1`}>{fix.label}</p>
          <p className="font-display italic text-sm leading-snug text-ink/65" style={{ fontWeight: 500 }}>{fix.text}</p>
        </div>
      )}

      {round && <StatsDeltaChip before={round.before} after={round.after} />}

      {!isCompare && (
        <>
          {open && (
            <div className="flex flex-col gap-1.5" id="breakdown">
              {rows.map(([label, a, b]) => {
                return (
                  <div key={label} className="grid grid-cols-[28px_minmax(0,1fr)_28px] items-center font-body text-[13px]">
                    <span className={`font-black tabular-nums ${a >= b ? 'text-ink' : 'text-ink/35'}`}>{Math.round(a)}</span>
                    <span className="text-center text-[10px] tracking-widest uppercase text-ink/45">{label}</span>
                    <span className={`font-black tabular-nums text-right ${b > a ? 'text-ink' : 'text-ink/35'}`}>{Math.round(b)}</span>
                  </div>
                );
              })}
            </div>
          )}
          <button
            type="button"
            onClick={() => setOpen(o => !o)}
            aria-expanded={open}
            aria-controls="breakdown"
            className="self-center min-h-11 font-body text-[13px] text-ink/60 touch-manipulation"
          >
            {open ? 'Hide the breakdown' : 'See the breakdown'}
          </button>
        </>
      )}

      {extra}

      <div className="flex-1" />

      <button type="button" onClick={primary.onClick} disabled={primary.busy} className={btnPrimary}>{primary.label}</button>
      {secondary && (
        <button type="button" onClick={secondary.onClick} disabled={secondary.busy} className={btnSecondary}>{secondary.label}</button>
      )}
    </div>
  );
}
