'use client';

import { useState, useRef } from 'react';

interface FTUEIntroProps {
  onDismiss: () => void;
}

function DotsProgress({ current, total }: { current: number; total: number }) {
  return (
    <div className="flex gap-1.5">
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          className={`h-1.5 rounded-full transition-all ${i === current ? 'w-6 bg-blast' : 'w-1.5 bg-ink/20'}`}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

/* ── Slide mockups ── */

function RoastMockup() {
  return (
    <div className="bg-panel border-2 border-ink/10 rounded-2xl overflow-hidden mx-auto max-w-[280px] shadow-sm">
      <div className="relative w-full h-32 bg-ink/10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="https://picsum.photos/id/1027/560/280"
          alt="Sample photo"
          className="w-full h-full object-cover"
        />
        <div className="absolute top-2 left-2">
          <span className="font-body font-black text-[9px] tracking-wide bg-ink text-panel rounded-full px-2.5 py-1 uppercase">
            ✓ Rule of thirds
          </span>
        </div>
      </div>
      <div className="px-4 pt-3 pb-3.5 space-y-2">
        <p className="font-body font-black text-[9px] tracking-widest text-blast uppercase">● Friend</p>
        <div className="flex items-end justify-between">
          <div className="font-body font-black text-ink leading-none tabular-nums" style={{ fontSize: 40, letterSpacing: '-0.03em' }}>
            7.2
          </div>
          <div className="font-body font-black text-[9px] tracking-widest text-ink/40 uppercase">SCORE</div>
        </div>
        <div className="border-t-2 border-dotted border-ink/30" />
        <p className="font-display italic text-ink/80 text-[12px] leading-snug" style={{ fontWeight: 500 }}>
          &ldquo;That lamp in the background is wearing a halo like it&rsquo;s the main character.&rdquo;
        </p>
      </div>
    </div>
  );
}

function VersusMockup() {
  return (
    <div className="mx-auto w-full max-w-[300px]">
      <div className="flex items-center justify-center gap-3">
        <div className="relative flex-1 max-w-[110px]">
          <div className="w-full aspect-[3/4] rounded-lg overflow-hidden bg-ink/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="https://picsum.photos/id/64/220/300" alt="Photo A" className="w-full h-full object-cover" />
          </div>
          <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-blast border-2 border-ink flex items-center justify-center">
            <span className="text-ink font-body font-black text-[10px]">★</span>
          </div>
        </div>
        <div className="font-body font-black text-ink text-xl shrink-0">VS</div>
        <div className="flex-1 max-w-[110px] aspect-[3/4] rounded-lg overflow-hidden bg-ink/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="https://picsum.photos/id/244/220/300" alt="Photo B" className="w-full h-full object-cover" />
        </div>
      </div>
      <div className="mt-3 flex items-center justify-center gap-3">
        <div className="flex-1 max-w-[110px] font-body font-black text-2xl text-blast tabular-nums text-center">8</div>
        <div className="text-xl shrink-0 w-8" />
        <div className="flex-1 max-w-[110px] font-body font-black text-2xl text-ink/35 tabular-nums text-center">5</div>
      </div>
      <div className="mt-2 bg-blast rounded-full px-4 py-1.5 text-center max-w-[180px] mx-auto">
        <span className="font-body font-black text-[10px] text-ink uppercase tracking-widest">● You win</span>
      </div>
    </div>
  );
}

function StatsMockup() {
  const photoIds = [1027, 64, 244, 1069];
  return (
    <div className="bg-panel border-2 border-ink/10 rounded-2xl px-4 py-4 mx-auto max-w-[280px] shadow-sm">
      {/* Thumbnail strip */}
      <div className="flex gap-1.5 mb-3">
        {photoIds.map(id => (
          <div key={id} className="flex-1 aspect-square rounded overflow-hidden bg-ink/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`https://picsum.photos/id/${id}/120/120`} alt="" className="w-full h-full object-cover" />
          </div>
        ))}
      </div>
      <div className="flex items-end justify-between mb-3">
        <div>
          <div className="font-body font-black text-ink leading-none tabular-nums" style={{ fontSize: 40, letterSpacing: '-0.03em' }}>
            6.8
          </div>
          <div className="font-body font-black text-[9px] tracking-widest text-ink/40 uppercase mt-0.5">SESSION AVG</div>
        </div>
        <div className="w-9 h-9 rounded-full bg-blast" />
      </div>
      <div className="border-t-2 border-dotted border-ink/30 mb-3" />
      <div className="space-y-1.5">
        {[
          { label: 'Composition', v: 7, w: 70 },
          { label: 'Exposure', v: 6, w: 60 },
          { label: 'Color', v: 7, w: 70 },
          { label: 'Creativity', v: 5, w: 50 },
        ].map(row => (
          <div key={row.label} className="flex items-center gap-2">
            <div className="w-16 font-body font-black text-[8px] text-ink/50 uppercase tracking-wider">{row.label}</div>
            <div className="flex-1 h-1.5 bg-ink/10 rounded-full overflow-hidden">
              <div className="h-full bg-blast rounded-full" style={{ width: `${row.w}%` }} />
            </div>
            <div className="w-3 font-body font-black text-[10px] text-ink text-right tabular-nums">{row.v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

const SLIDES = [
  {
    eyebrow: 'Feature 01',
    title: ['Real feedback.', 'Not compliments.'],
    body: 'Upload a shot. Pick a critic voice. Get specific, funny feedback tied to what&rsquo;s in the frame — not generic advice.',
    mockup: <RoastMockup />,
  },
  {
    eyebrow: 'Feature 02',
    title: ['1v1 photo', 'battles.'],
    body: 'Challenge a friend on composition, vibe, creativity, or roast-worthiness. AI picks a winner and roasts both photos.',
    mockup: <VersusMockup />,
  },
  {
    eyebrow: 'Feature 03',
    title: ['See your', 'patterns.'],
    body: 'Upload multiple photos in one shoot. See what you keep doing right (and wrong) across composition, exposure, and color.',
    mockup: <StatsMockup />,
  },
];

export default function FTUEIntro({ onDismiss }: FTUEIntroProps) {
  const [idx, setIdx] = useState(0);
  const total = SLIDES.length;
  const isLast = idx === total - 1;
  const slide = SLIDES[idx];

  const touchStartX = useRef(0);
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 60) {
      if (diff > 0 && idx < total - 1) setIdx(idx + 1);
      else if (diff < 0 && idx > 0) setIdx(idx - 1);
    }
  };

  const next = () => (isLast ? onDismiss() : setIdx(idx + 1));
  const back = () => idx > 0 && setIdx(idx - 1);

  return (
    <div
      className="fixed inset-0 z-[60] bg-panel flex flex-col"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Top row: logo + skip */}
      <div className="flex items-center justify-between px-5 pt-5 pb-3 shrink-0">
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-ink shrink-0" aria-hidden="true" />
          <span className="font-display font-bold text-2xl text-ink leading-none">unsuck</span>
        </div>
        <button
          onClick={onDismiss}
          className="font-body font-black text-xs text-ink/40 uppercase tracking-widest touch-manipulation"
        >
          Skip
        </button>
      </div>

      {/* Progress */}
      <div className="px-5 pb-3 shrink-0">
        <DotsProgress current={idx} total={total} />
      </div>

      {/* Scrollable content */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-4">
        <div className="space-y-4">
          <p className="font-body font-black text-[10px] tracking-widest text-blast uppercase">
            ● {slide.eyebrow}
          </p>
          <h1
            className="font-body font-black text-ink leading-[0.95]"
            style={{ fontSize: 'clamp(36px, 11vw, 44px)', letterSpacing: '-0.02em' }}
          >
            {slide.title[0]}<br />{slide.title[1]}
          </h1>
          <p
            className="font-body text-ink/60 text-sm leading-snug max-w-[320px]"
            dangerouslySetInnerHTML={{ __html: slide.body }}
          />
          <div className="pt-4 pb-2 flex items-center justify-center">
            {slide.mockup}
          </div>
        </div>
      </div>

      {/* Bottom CTA row */}
      <div className="px-5 pt-3 pb-6 shrink-0 space-y-2 border-t border-ink/5 bg-panel">
        <div className="flex gap-2">
          {idx > 0 && (
            <button
              onClick={back}
              className="px-5 py-4 border-2 border-ink/25 rounded-full font-body font-black text-sm text-ink uppercase tracking-wide touch-manipulation active:bg-ink/5 shrink-0"
              aria-label="Previous slide"
            >
              ←
            </button>
          )}
          <button
            onClick={next}
            className="flex-1 bg-blast text-ink rounded-full py-4 font-body font-black text-base uppercase tracking-wide touch-manipulation active:opacity-80 focus-visible:outline focus-visible:outline-4 focus-visible:outline-blast focus-visible:outline-offset-2"
          >
            {isLast ? "Let's go →" : 'Next →'}
          </button>
        </div>
        <p className="text-center font-body text-xs text-ink/35">
          {idx + 1} of {total}
        </p>
      </div>
    </div>
  );
}
