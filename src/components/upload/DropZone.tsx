'use client';

import { useCallback } from 'react';
import { useAnalysis } from '@/context/AnalysisContext';

const MAX_IMAGES = 5;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const INPUT_ID = 'dropzone-file-input';

export default function DropZone() {
  const { images, addImage } = useAnalysis();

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
      if (images.length < MAX_IMAGES) handleFiles(e.dataTransfer.files);
    },
    [handleFiles, images.length]
  );

  const isFull = images.length >= MAX_IMAGES;

  return (
    <label
      htmlFor={INPUT_ID}
      onDrop={onDrop}
      onDragOver={e => e.preventDefault()}
      aria-disabled={isFull}
      className={`
        block border-4 border-dashed border-ink bg-panel/80
        flex flex-col items-center justify-center
        min-h-[180px] p-8 text-center rounded-sm
        transition-colors
        focus-within:outline focus-within:outline-4 focus-within:outline-blast focus-within:outline-offset-2
        ${isFull ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer active:bg-blast/30'}
      `}
    >
      <input
        id={INPUT_ID}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={e => handleFiles(e.target.files)}
        disabled={isFull}
      />

      {isFull ? (
        <>
          <span className="text-5xl mb-2" aria-hidden="true">✓</span>
          <p className="font-display text-2xl text-ink">5 SHOTS LOCKED IN</p>
          <p className="font-body text-sm text-ink/60 mt-1">Remove one to swap it out</p>
        </>
      ) : (
        <>
          <span className="text-5xl mb-3" aria-hidden="true">📸</span>
          <p className="font-display text-2xl text-ink">TAP TO ADD PHOTOS</p>
          <p className="font-body text-sm text-ink/60 mt-1">
            Camera roll, files, or drag &amp; drop
          </p>
          <p className="font-body text-xs text-ink/40 mt-1">
            {images.length}/{MAX_IMAGES} added · JPG, PNG, WEBP, HEIC
          </p>
        </>
      )}
    </label>
  );
}
