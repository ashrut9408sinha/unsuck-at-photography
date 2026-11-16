'use client';

import Image from 'next/image';
import { useAnalysis } from '@/context/AnalysisContext';

const MAX_IMAGES = 5;

export default function ThumbnailStrip() {
  const { images, removeImage } = useAnalysis();

  if (images.length === 0) return null;

  return (
    <div className="flex gap-3 justify-center overflow-x-auto py-1">
      {images.map((img, i) => (
        <div key={img.id} className="relative shrink-0 w-[54px] h-[54px] rounded-full overflow-hidden bg-ink border-2 border-ink">
          <Image
            src={img.previewUrl}
            alt={`Photo ${i + 1}`}
            fill
            className="object-cover"
            sizes="54px"
            unoptimized
          />
          {/* Orange number badge */}
          <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-blast border-2 border-panel flex items-center justify-center pointer-events-none">
            <span className="font-body font-black text-white text-[10px] leading-none">{i + 1}</span>
          </div>
          {/* Remove on tap — full overlay */}
          <button
            onClick={() => removeImage(img.id)}
            aria-label={`Remove photo ${i + 1}`}
            className="absolute inset-0 w-full h-full rounded-full bg-ink/70 opacity-0 hover:opacity-100 focus-visible:opacity-100 flex items-center justify-center touch-manipulation transition-opacity"
          >
            <span className="font-body text-white text-base leading-none">✕</span>
          </button>
        </div>
      ))}

      {/* Dashed add-more circle */}
      {images.length < MAX_IMAGES && (
        <label
          htmlFor="dropzone-file-input"
          className="shrink-0 w-[54px] h-[54px] rounded-full border-2 border-dashed border-ink/35 flex items-center justify-center cursor-pointer text-ink/35 hover:border-ink/60 transition-colors"
          aria-label="Add more photos"
        >
          <span className="font-body text-xl leading-none">＋</span>
        </label>
      )}
    </div>
  );
}
