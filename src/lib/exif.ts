'use client';

import { ExifData } from '@/types';

function formatShutterSpeed(seconds: number): string {
  if (seconds >= 1) return `${seconds}s`;
  const fraction = Math.round(1 / seconds);
  return `1/${fraction}s`;
}

export async function extractExif(file: File): Promise<ExifData> {
  try {
    const exifr = (await import('exifr')).default;
    const raw = await exifr.parse(file, {
      tiff: true,
      exif: true,
      gps: false,
      xmp: false,
    });

    if (!raw) return { hasExif: false };

    const make = (raw.Make ?? '').trim();
    const model = (raw.Model ?? '').trim();
    const camera = [make, model].filter(Boolean).join(' ') || undefined;

    return {
      iso: raw.ISO ? Number(raw.ISO) : undefined,
      shutterSpeedRaw: raw.ExposureTime ? Number(raw.ExposureTime) : undefined,
      shutterSpeed: raw.ExposureTime ? formatShutterSpeed(Number(raw.ExposureTime)) : undefined,
      aperture: raw.FNumber ? Number(raw.FNumber) : undefined,
      focalLength: raw.FocalLength ? Math.round(Number(raw.FocalLength)) : undefined,
      camera,
      lens: raw.LensModel?.trim() || undefined,
      takenAt: raw.DateTimeOriginal instanceof Date
        ? raw.DateTimeOriginal.toTimeString().slice(0, 5)
        : undefined,
      hasExif: true,
    };
  } catch {
    return { hasExif: false };
  }
}
