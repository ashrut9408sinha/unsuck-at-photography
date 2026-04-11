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
  const showStatsBtn = !isSummary && isLast && patternReady;

  return (
    <div className="sticky top-0 z-20 bg-blast border-b-3 border-ink flex items-center justify-between px-4 py-2 shadow-panel">
      <button
        onClick={onPrev}
        disabled={isFirst || isSummary}
        className="font-display text-xl border-3 border-ink bg-panel px-3 py-1 shadow-panel disabled:opacity-30 active:translate-y-px active:shadow-none touch-manipulation"
      >
        ◀ PREV
      </button>

      <div className="font-display text-center text-ink">
        {isSummary ? (
          <span className="text-lg">YOUR STATS</span>
        ) : (
          <span className="text-lg">SHOT {current + 1} / {total}</span>
        )}
      </div>

      <div className="flex gap-2">
        {showStatsBtn ? (
          <button
            onClick={onSummary}
            className="font-display text-sm border-3 border-ink bg-ink text-blast px-3 py-1 shadow-panel active:translate-y-px active:shadow-none touch-manipulation leading-tight text-center"
          >
            CHECK YOUR<br />STATS →
          </button>
        ) : (
          <button
            onClick={onNext}
            disabled={isLast || isSummary}
            className="font-display text-xl border-3 border-ink bg-panel px-3 py-1 shadow-panel disabled:opacity-30 active:translate-y-px active:shadow-none touch-manipulation"
          >
            NEXT ▶
          </button>
        )}
      </div>
    </div>
  );
}
