'use client';

import type { RoastFrame } from '@/lib/claude';

// "Frame it better": your photo with the suggested crop closing in from the full frame, then holding.
export default function FramingDiagram({ frame, photoUrl }: { frame: RoastFrame; photoUrl: string }) {
  const [x, y, w, h] = frame.crop;
  const vars = { '--l': `${x * 100}%`, '--t': `${y * 100}%`, '--w': `${w * 100}%`, '--h': `${h * 100}%` } as React.CSSProperties;
  return (
    <div className="flex items-center gap-3.5 bg-ink/[0.05] rounded-2xl p-2.5 pr-4">
      <div className="relative w-[120px] h-[120px] shrink-0 overflow-hidden rounded-xl bg-ink/10" role="img" aria-label={`Suggested crop: ${frame.technique}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photoUrl && <img src={photoUrl} alt="" className="absolute inset-0 w-full h-full object-cover" />}
        <span className="absolute rounded-[3px] border-2 border-on-scrim frame-in" style={{ ...vars, boxShadow: '0 0 0 200px rgba(22,19,15,.55)' }} aria-hidden="true">
          {/* rule-of-thirds guides inside the crop */}
          <span className="absolute inset-0 frame-thirds" />
        </span>
      </div>
      <div className="min-w-0">
        <p className="font-body font-black text-[10px] tracking-[0.12em] uppercase text-blast">Frame it better</p>
        <p className="font-body font-black text-[15px] leading-tight capitalize mt-0.5">{frame.technique}</p>
        {frame.why && <p className="font-body text-xs text-ink/55 leading-snug mt-1">{frame.why}</p>}
      </div>
    </div>
  );
}
