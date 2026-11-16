'use client';

import { BattleVerdict, BattleMetric, MatchMode } from '@/types';

interface VersusCardProps {
  photoAUrl: string;
  photoBUrl: string;
  verdict: BattleVerdict;
  metric: BattleMetric;
  isOwner: boolean;
  mode?: MatchMode;
  onRematch?: () => void;
  // Compare only: take the picked shot into a battle
  onBattleWithWinner?: () => void;
}

const METRIC_LABELS: Record<BattleMetric, string> = {
  composition: 'Composition',
  vibe: 'Vibe',
  creativity: 'Creativity',
  roast: 'Roast-worthiness',
  goofy: 'Goofiness',
};

const DIMS = ['composition', 'exposure', 'color', 'sharpness', 'creativity'] as const;

export default function VersusCard({ photoAUrl, photoBUrl, verdict, metric, isOwner, mode = 'battle', onRematch, onBattleWithWinner }: VersusCardProps) {
  const { microScores } = verdict;
  const isCompare = mode === 'compare';
  // In compare both shots are yours; "you" is slot A
  const mySlot = isCompare || isOwner ? 'A' : 'B';
  const youWon = verdict.winner === mySlot;
  const winnerName = verdict.winner === 'A' ? 'Shot 1' : 'Shot 2';
  const loserName = verdict.winner === 'A' ? 'Shot 2' : 'Shot 1';

  // Battle: your own fix. Compare: the fix for the shot that lost.
  const fix = isCompare
    ? (verdict.winner === 'A' ? verdict.fixB : verdict.fixA)
    : (mySlot === 'A' ? verdict.fixA : verdict.fixB);
  const fixLabel = isCompare ? `Fix ${loserName.toLowerCase()} →` : 'Your fix →';

  return (
    <div className="px-5 py-5 space-y-4">
      {/* Logo row */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-ink shrink-0" aria-hidden="true" />
          <span className="font-display font-bold text-xl text-ink leading-none">unsuck</span>
        </div>
        <span className="font-body font-black text-[10px] tracking-widest text-ink/40 uppercase">
          {METRIC_LABELS[metric]} {isCompare ? 'compare' : 'battle'}
        </span>
      </div>

      {/* Dotted rule */}
      <div className="border-t-2 border-dotted border-ink/35" />

      {/* Photos side by side */}
      <div className="grid grid-cols-2 gap-3">
        {[
          { url: photoAUrl, label: isCompare ? 'Shot 1' : isOwner ? 'You' : 'Them', roast: verdict.roastA, slot: 'A' as const },
          { url: photoBUrl, label: isCompare ? 'Shot 2' : isOwner ? 'Them' : 'You', roast: verdict.roastB, slot: 'B' as const },
        ].map(({ url, label, roast, slot }) => {
          const isWinner = verdict.winner === slot;
          return (
            <div key={slot}>
              <div className="relative w-full aspect-[3/4] overflow-hidden bg-ink/10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={`Photo ${slot}`} className="w-full h-full object-cover" crossOrigin="anonymous" />
                {isWinner && (
                  <div className="absolute top-2 right-2 w-7 h-7 rounded-full bg-blast border-2 border-ink flex items-center justify-center z-10">
                    <span className="font-body font-black text-[10px] text-ink">★</span>
                  </div>
                )}
              </div>
              <div className="mt-1.5 space-y-0.5">
                <p className={`font-body font-black text-[10px] tracking-widest uppercase ${isWinner ? 'text-blast' : 'text-ink/40'}`}>
                  {label}
                </p>
                {!isCompare && roast && (
                  <p className="font-body text-[10px] text-ink/50 leading-snug italic">{roast}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Winner callout */}
      <div
        className="py-3 px-4 text-center"
        style={{ borderTop: '2px dotted rgba(22,19,15,0.35)', borderBottom: '2px dotted rgba(22,19,15,0.35)' }}
      >
        <p className="font-body font-black text-[10px] tracking-widest text-blast uppercase mb-1">
          {isCompare ? '● Post this one' : `● ${METRIC_LABELS[metric]} winner`}
        </p>
        <p className="font-body font-black text-lg text-ink uppercase">
          {isCompare ? winnerName : youWon ? 'You win!' : 'They win!'}
        </p>
      </div>

      {/* Verdict */}
      <div>
        <p className="font-display font-bold text-base text-ink leading-snug" style={{ fontWeight: 500 }}>
          {verdict.verdict}
        </p>
      </div>

      {/* Fix */}
      {fix && (
        <div className="border-l-[3px] border-blast pl-3 py-0.5">
          <p className="font-body font-black text-[9px] tracking-widest text-blast uppercase leading-none mb-1">
            {fixLabel}
          </p>
          <p className="font-display italic text-[13px] text-ink/60 leading-snug" style={{ fontWeight: 500 }}>
            {fix}
          </p>
        </div>
      )}

      {/* Micro-scores — battle only */}
      {!isCompare && (
        <div style={{ borderTop: '2px dotted rgba(22,19,15,0.35)' }} className="pt-3">
          <p className="font-body font-black text-[9px] tracking-widest text-ink/40 uppercase mb-2.5">Breakdown</p>
          <div className="space-y-2">
            {DIMS.map(dim => {
              const scores = microScores[dim] ?? [5, 5];
              const [rawA, rawB] = scores;
              const [scoreYou, scoreThem] = isOwner ? [rawA, rawB] : [rawB, rawA];
              const youBetter = scoreYou >= scoreThem;
              return (
                <div key={dim} className="flex items-center gap-3">
                  <div className={`w-8 shrink-0 text-right font-body font-black text-sm tabular-nums ${youBetter ? 'text-blast' : 'text-ink/35'}`}>
                    {scoreYou}
                  </div>
                  <div className="flex-1 min-w-0 text-center font-body text-[9px] text-ink/40 uppercase tracking-wider">{dim}</div>
                  <div className={`w-8 shrink-0 text-left font-body font-black text-sm tabular-nums ${!youBetter ? 'text-blast' : 'text-ink/35'}`}>
                    {scoreThem}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CTA */}
      {onRematch && (
        <button
          onClick={onRematch}
          className="w-full font-body font-black text-base uppercase text-panel bg-ink rounded-full py-4 touch-manipulation active:opacity-80 focus-visible:outline focus-visible:outline-4 focus-visible:outline-ink focus-visible:outline-offset-2"
        >
          {isCompare ? 'Compare again →' : youWon ? 'Go again →' : 'Try again →'}
        </button>
      )}
      {isCompare && onBattleWithWinner && (
        <button
          onClick={onBattleWithWinner}
          className="w-full font-body text-xs text-ink/50 text-center touch-manipulation"
        >
          Battle a friend with {winnerName.toLowerCase()} →
        </button>
      )}
    </div>
  );
}
