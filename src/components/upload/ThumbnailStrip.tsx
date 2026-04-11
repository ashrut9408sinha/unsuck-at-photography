'use client';

import Image from 'next/image';
import { useAnalysis } from '@/context/AnalysisContext';

export default function ThumbnailStrip() {
  const { images, removeImage } = useAnalysis();

  if (images.length === 0) return null;

  return (
    <div className="flex gap-3 overflow-x-auto pb-2 mt-4">
      {images.map((img, i) => (
        <div
          key={img.id}
          className="relative shrink-0 w-20 h-20 border-3 border-ink shadow-panel bg-ink"
        >
          <Image
            src={img.previewUrl}
            alt={`Photo ${i + 1}`}
            fill
            className="object-cover"
            sizes="80px"
            unoptimized
          />
          {/* Number badge */}
          <div className="absolute top-0.5 left-0.5 bg-blast border border-ink font-display text-xs px-1 leading-tight">
            {i + 1}
          </div>
          {/* Remove button */}
          <button
            onClick={() => removeImage(img.id)}
            className="absolute top-0.5 right-0.5 bg-danger border border-ink text-white font-display text-xs w-5 h-5 flex items-center justify-center leading-none touch-manipulation"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
