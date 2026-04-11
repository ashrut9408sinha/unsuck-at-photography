'use client';

import { useRef, useCallback } from 'react';
import { useAnalysis } from '@/context/AnalysisContext';

const MAX_IMAGES = 5;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

export default function DropZone() {
  const { images, addImage } = useAnalysis();
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (!files) return;
      const available = MAX_IMAGES - images.length;
      Array.from(files)
        .slice(0, available)
        .filter(f => ACCEPTED.includes(f.type) || f.name.match(/\.(jpg|jpeg|png|webp|heic|heif)$/i))
        .forEach(addImage);
    },
    [images.length, addImage]
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      handleFiles(e.dataTransfer.files);
    },
    [handleFiles]
  );

  const isFull = images.length >= MAX_IMAGES;

  return (
    <div
      onDrop={onDrop}
      onDragOver={e => e.preventDefault()}
      onClick={() => !isFull && inputRef.current?.click()}
      className={`
        border-4 border-dashed border-ink bg-panel/80
        flex flex-col items-center justify-center
        min-h-[180px] p-8 text-center rounded-sm
        transition-colors cursor-pointer
        ${isFull ? 'opacity-50 cursor-not-allowed' : 'active:bg-blast/30'}
      `}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        capture="environment"
        className="hidden"
        onChange={e => handleFiles(e.target.files)}
        disabled={isFull}
      />

      {isFull ? (
        <>
          <span className="text-5xl mb-2">✓</span>
          <p className="font-display text-2xl text-ink">5 SHOTS LOCKED IN</p>
          <p className="font-body text-sm text-ink/60 mt-1">Remove one to swap it out</p>
        </>
      ) : (
        <>
          <span className="text-5xl mb-3">📸</span>
          <p className="font-display text-2xl text-ink">TAP TO ADD PHOTOS</p>
          <p className="font-body text-sm text-ink/60 mt-1">
            Camera roll, files, or drag &amp; drop
          </p>
          <p className="font-body text-xs text-ink/40 mt-1">
            {images.length}/{MAX_IMAGES} added · JPG, PNG, WEBP, HEIC
          </p>
        </>
      )}
    </div>
  );
}
