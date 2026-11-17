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
      className="relative block cursor-pointer"
      style={{ width: 210, height: 210 }}
    >
      <input
        id={INPUT_ID}
        type="file"
        accept="image/*,.heic,.heif,.avif,.webp,.tif,.tiff"
        multiple
        className="sr-only"
        onChange={e => handleFiles(e.target.files)}
        disabled={isFull}
      />

      {/* Main circle */}
      <div
        className={`w-[210px] h-[210px] rounded-full bg-ink flex flex-col items-center justify-center text-center transition-opacity ${
          isFull ? 'opacity-70' : 'active:opacity-75'
        }`}
      >
        {isFull ? (
          <div className="space-y-1">
            <p className="font-body font-black text-panel text-sm uppercase tracking-wide">5 shots</p>
            <p className="font-body text-panel/50 text-xs">locked in</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1">
            <span
              className="font-body font-black text-panel leading-none"
              style={{ fontSize: 56, lineHeight: 0.8 }}
              aria-hidden="true"
            >
              ＋
            </span>
            <p className="font-body font-black text-xs tracking-widest text-panel mt-1.5">
              ADD PHOTOS
            </p>
          </div>
        )}
      </div>

      {/* Orange accent circle — bottom-right overlap */}
      {!isFull && (
        <div
          className="absolute bottom-2 right-1.5 w-[52px] h-[52px] rounded-full bg-blast border-4 border-panel pointer-events-none"
          aria-hidden="true"
        />
      )}
    </label>
  );
}
