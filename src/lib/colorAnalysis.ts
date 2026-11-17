'use client';

import { ColorInfo, BrightnessZone } from '@/types';

interface RGB { r: number; g: number; b: number }

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const r1 = r / 255, g1 = g / 255, b1 = b / 255;
  const max = Math.max(r1, g1, b1), min = Math.min(r1, g1, b1);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r1) h = ((g1 - b1) / d + (g1 < b1 ? 6 : 0)) / 6;
  else if (max === g1) h = ((b1 - r1) / d + 2) / 6;
  else h = ((r1 - g1) / d + 4) / 6;
  return { h: h * 360, s, l };
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}

function medianCut(pixels: RGB[], depth: number): RGB[] {
  if (depth === 0 || pixels.length === 0) {
    if (pixels.length === 0) return [{ r: 128, g: 128, b: 128 }];
    const sum = pixels.reduce((a, p) => ({ r: a.r + p.r, g: a.g + p.g, b: a.b + p.b }), { r: 0, g: 0, b: 0 });
    return [{ r: Math.round(sum.r / pixels.length), g: Math.round(sum.g / pixels.length), b: Math.round(sum.b / pixels.length) }];
  }
  const rRange = Math.max(...pixels.map(p => p.r)) - Math.min(...pixels.map(p => p.r));
  const gRange = Math.max(...pixels.map(p => p.g)) - Math.min(...pixels.map(p => p.g));
  const bRange = Math.max(...pixels.map(p => p.b)) - Math.min(...pixels.map(p => p.b));
  const channel: keyof RGB = rRange >= gRange && rRange >= bRange ? 'r' : gRange >= bRange ? 'g' : 'b';
  pixels.sort((a, b) => a[channel] - b[channel]);
  const mid = Math.floor(pixels.length / 2);
  return [...medianCut(pixels.slice(0, mid), depth - 1), ...medianCut(pixels.slice(mid), depth - 1)];
}

const ZONE_NAMES = [
  'top-left', 'top-center', 'top-right',
  'middle-left', 'center', 'middle-right',
  'bottom-left', 'bottom-center', 'bottom-right',
];

function analyzeBrightnessZones(data: Uint8ClampedArray, w: number, h: number): BrightnessZone[] {
  const cols = 3, rows = 3;
  const zoneW = w / cols, zoneH = h / rows;
  const results: BrightnessZone[] = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      let totalL = 0, count = 0;
      const x0 = Math.floor(col * zoneW), x1 = Math.floor((col + 1) * zoneW);
      const y0 = Math.floor(row * zoneH), y1 = Math.floor((row + 1) * zoneH);

      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * w + x) * 4;
          if (data[i + 3] > 128) {
            totalL += rgbToHsl(data[i], data[i + 1], data[i + 2]).l;
            count++;
          }
        }
      }

      const avgL = count > 0 ? totalL / count : 0.5;
      const label: BrightnessZone['label'] =
        avgL >= 0.85 ? 'blown' :
        avgL >= 0.55 ? 'bright' :
        avgL >= 0.20 ? 'medium' : 'dark';

      results.push({ zone: ZONE_NAMES[row * cols + col], label });
    }
  }
  return results;
}

function classifyHarmony(pixels: RGB[]): ColorInfo['harmony'] {
  const sample = pixels.slice(0, 200);
  const hues = sample.map(p => rgbToHsl(p.r, p.g, p.b)).filter(h => h.s > 0.2).map(h => h.h);
  if (hues.length < 5) return 'monochromatic';

  const avgSat = sample.reduce((a, p) => a + rgbToHsl(p.r, p.g, p.b).s, 0) / sample.length;
  if (avgSat < 0.15) return 'monochromatic';

  const hueRange = Math.max(...hues) - Math.min(...hues);
  if (hueRange < 45) return 'analogous';
  if (hueRange > 150 && hueRange < 210) return 'complementary';

  const sorted = [...hues].sort((a, b) => a - b).slice(0, 6);
  const gaps = sorted.map((h, i) => sorted[(i + 1) % sorted.length] - h);
  if (gaps.some(g => g > 100 && g < 140)) return 'triadic';

  return 'mixed';
}

export async function analyzeColors(file: File): Promise<ColorInfo> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      const canvas = document.createElement('canvas');
      const scale = Math.min(250 / img.width, 250 / img.height, 1);
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      const pixels: RGB[] = [];

      for (let i = 0; i < data.length; i += 20) {
        if (data[i + 3] > 128) {
          pixels.push({ r: data[i], g: data[i + 1], b: data[i + 2] });
        }
      }

      if (pixels.length === 0) {
        resolve({ dominant: ['#808080'], harmony: 'mixed', saturation: 0.5, highlightRatio: 0.1, brightnessZones: [] });
        return;
      }

      const dominantRgb = medianCut([...pixels], 3).slice(0, 5);
      const dominant = dominantRgb.map(p => rgbToHex(p.r, p.g, p.b));

      const avgSat = pixels.reduce((a, p) => a + rgbToHsl(p.r, p.g, p.b).s, 0) / pixels.length;
      const highlightCount = pixels.filter(p => rgbToHsl(p.r, p.g, p.b).l > 0.85).length;
      const brightnessZones = analyzeBrightnessZones(data, canvas.width, canvas.height);

      resolve({
        dominant,
        harmony: classifyHarmony(pixels),
        saturation: Math.round(avgSat * 100) / 100,
        highlightRatio: Math.round((highlightCount / pixels.length) * 100) / 100,
        brightnessZones,
      });
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ dominant: ['#808080'], harmony: 'mixed', saturation: 0.5, highlightRatio: 0.1, brightnessZones: [] });
    };

    img.src = url;
  });
}

// Resize to at most maxDimension and return JPEG base64. Throws (never returns '') when the photo can't be decoded,
// so callers can say so instead of sending an empty image.
export async function resizeImageToBase64(file: File, maxDimension = 1200): Promise<string> {
  let source: ImageBitmap | HTMLImageElement | null = null;
  try {
    // createImageBitmap applies EXIF rotation and handles big photos better than <img>
    source = await createImageBitmap(file, { imageOrientation: 'from-image', resizeWidth: maxDimension * 2, resizeQuality: 'high' })
      .catch(() => createImageBitmap(file, { imageOrientation: 'from-image' }));
  } catch {
    source = await new Promise<HTMLImageElement | null>(resolve => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }
  if (!source || !source.width || !source.height) throw new Error('This photo’s format didn’t open. Try a JPEG, or take a screenshot of it.');
  const scale = Math.min(maxDimension / source.width, maxDimension / source.height, 1);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
  if ('close' in source) source.close();
  const b64 = canvas.toDataURL('image/jpeg', 0.85).split(',')[1] ?? '';
  if (!b64) throw new Error('This photo’s format didn’t open. Try a JPEG, or take a screenshot of it.');
  return b64;
}
