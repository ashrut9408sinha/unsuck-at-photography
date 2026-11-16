'use client';

interface ChapterNavProps {
  current: number; // 0-based; -1 = summary
  total: number;
  onPrev: () => void;
  onNext: () => void;
  onSummary: () => void;
  patternReady?: boolean;
}

export default function ChapterNav({ current, total, onPrev, onNext, onSummary, patternReady }: ChapterNavProps) {
  const isSummary = current === -1;
  const isFirst = current === 0;
  const isLast = current === total - 1;

  if (isSummary) {
    return (
      <div className="sticky top-0 z-20 bg-blast px-5 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-[10px] h-[10px] rounded-full bg-ink shrink-0" aria-hidden="true" />
          <span className="font-display font-bold text-lg text-ink leading-none">unsuck</span>
        </div>
        <button
          onClick={onPrev}
          className="font-body font-black text-xs text-ink uppercase tracking-widest touch-manipulation active:opacity-60"
        >
          ← Back to shots
        </button>
      </div>
    );
  }

  return (
    <div className="sticky top-0 z-20 bg-panel px-5 pt-4 pb-3">
      {/* Ticket rule: SHOT 01 ——— OF 03 › */}
      <div className="flex items-center gap-2.5">
        <span className="font-body font-black text-xs tracking-widest text-ink uppercase tabular-nums">
          SHOT {String(current + 1).padStart(2, '0')}
        </span>
        <div className="flex-1 border-t border-ink/40" />
        <span className="font-body font-black text-xs tracking-widest text-ink/45 uppercase tabular-nums">
          OF {String(total).padStart(2, '0')}
        </span>
        {/* Next / Stats button — circle with › */}
        {patternReady && isLast ? (
          <button
            onClick={onSummary}
            className="w-8 h-8 rounded-full bg-blast text-ink flex items-center justify-center font-body font-black text-sm touch-manipulation active:opacity-75 ml-1.5"
            aria-label="See your stats"
          >
            ›
          </button>
        ) : (
          <button
            onClick={onNext}
            disabled={isLast}
            className="w-8 h-8 rounded-full bg-ink text-panel flex items-center justify-center font-body font-black text-sm disabled:opacity-25 touch-manipulation active:opacity-75 ml-1.5"
            aria-label="Next photo"
          >
            ›
          </button>
        )}
      </div>
    </div>
  );
}
