'use client';

import { useState } from 'react';
import Image from 'next/image';

interface ImageWithGridProps {
  src: string;
  alt: string;
  ruleOfThirds: boolean;
}

export default function ImageWithGrid({ src, alt, ruleOfThirds }: ImageWithGridProps) {
  const [showGrid, setShowGrid] = useState(false);

  return (
    <div className="relative w-full">
      <div className="relative w-full aspect-[4/3] bg-ink overflow-hidden">
        <Image
          src={src}
          alt={alt}
          fill
          className="object-cover"
          sizes="(max-width: 768px) 100vw, 50vw"
          unoptimized
        />

        {showGrid && (
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-0 bottom-0 border-r border-white/50" style={{ left: '33.33%' }} />
            <div className="absolute top-0 bottom-0 border-r border-white/50" style={{ left: '66.66%' }} />
            <div className="absolute left-0 right-0 border-b border-white/50" style={{ top: '33.33%' }} />
            <div className="absolute left-0 right-0 border-b border-white/50" style={{ top: '66.66%' }} />
            {[
              { top: '33.33%', left: '33.33%' },
              { top: '33.33%', left: '66.66%' },
              { top: '66.66%', left: '33.33%' },
              { top: '66.66%', left: '66.66%' },
            ].map((pos, i) => (
              <div
                key={i}
                className="absolute w-3 h-3 rounded-full bg-blast border-2 border-white -translate-x-1/2 -translate-y-1/2"
                style={{ top: pos.top, left: pos.left }}
              />
            ))}
          </div>
        )}

        {/* Rule of thirds badge — pill, top-left */}
        <div className="absolute top-3 left-3">
          <span className="font-body font-black text-[10px] tracking-wide bg-ink text-panel rounded-full px-3 py-1.5 uppercase">
            {ruleOfThirds ? '✓ Rule of thirds' : '✗ Centered'}
          </span>
        </div>

        {/* Grid toggle — pill, bottom-right */}
        <button
          onClick={() => setShowGrid(g => !g)}
          className="absolute bottom-3 right-3 font-body font-black text-[11px] bg-ink/65 text-panel rounded-full px-3 py-1.5 touch-manipulation active:opacity-80"
        >
          {showGrid ? 'Hide grid' : 'Show grid'}
        </button>
      </div>
    </div>
  );
}
