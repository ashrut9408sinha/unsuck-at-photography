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
      <div className="relative w-full aspect-[4/3] bg-ink overflow-hidden border-3 border-ink">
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
            {/* Vertical thirds */}
            <div className="absolute top-0 bottom-0 border-r-2 border-white/60" style={{ left: '33.33%' }} />
            <div className="absolute top-0 bottom-0 border-r-2 border-white/60" style={{ left: '66.66%' }} />
            {/* Horizontal thirds */}
            <div className="absolute left-0 right-0 border-b-2 border-white/60" style={{ top: '33.33%' }} />
            <div className="absolute left-0 right-0 border-b-2 border-white/60" style={{ top: '66.66%' }} />
            {/* Intersection dots */}
            {[
              { top: '33.33%', left: '33.33%' },
              { top: '33.33%', left: '66.66%' },
              { top: '66.66%', left: '33.33%' },
              { top: '66.66%', left: '66.66%' },
            ].map((pos, i) => (
              <div
                key={i}
                className="absolute w-3 h-3 rounded-full bg-blast border-2 border-ink -translate-x-1/2 -translate-y-1/2"
                style={{ top: pos.top, left: pos.left }}
              />
            ))}
          </div>
        )}

        {/* Grid toggle button */}
        <button
          onClick={() => setShowGrid(g => !g)}
          className="absolute bottom-2 right-2 font-display text-xs bg-ink/80 text-blast border border-blast px-2 py-1 touch-manipulation"
        >
          {showGrid ? 'HIDE GRID' : 'SHOW GRID'}
        </button>

        {/* Rule of thirds badge */}
        <div
          className={`absolute top-2 left-2 font-display text-xs px-2 py-1 border-2 border-ink ${ruleOfThirds ? 'bg-good text-white' : 'bg-danger text-white'}`}
        >
          {ruleOfThirds ? '✓ THIRDS' : '✗ CENTERED'}
        </div>
      </div>
    </div>
  );
}
