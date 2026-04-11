import { ExifData } from '@/types';
import { exposureLabel } from '@/lib/utils';

interface ExposureBarProps {
  label: 'underexposed' | 'good' | 'overexposed' | 'unknown';
  assessment: string;
  tips: string[];
  exif?: ExifData;
}

const POSITIONS = { underexposed: 15, good: 50, overexposed: 85, unknown: 50 };

function getExifInsight(exif: ExifData): string | null {
  if (!exif.hasExif) return null;
  const { shutterSpeedRaw, shutterSpeed, iso, aperture } = exif;

  if (shutterSpeedRaw && shutterSpeedRaw > 1 / 60) {
    return `Shutter at ${shutterSpeed} — below 1/60s and camera shake creeps in like an uninvited guest.`;
  }
  if (iso && iso > 3200) {
    return `ISO ${iso} is deep in low-light territory. That grain? The camera doing its desperate best.`;
  }
  if (iso && iso > 1600) {
    return `ISO ${iso} — medium-high. Acceptable indoors, but try finding a brighter spot first.`;
  }
  if (aperture && aperture > 11) {
    return `f/${aperture} barely lets light in — tough without bright daylight. Fine for landscapes, harsh everywhere else.`;
  }
  if (aperture && aperture <= 1.8) {
    return `f/${aperture} is wide open. Beautiful blurry background, but the focus window is razor thin — a centimeter off and it's mush.`;
  }
  return null;
}

export default function ExposureBar({ label, assessment, tips, exif }: ExposureBarProps) {
  const { text, color } = exposureLabel(label);
  const position = POSITIONS[label];
  const insight = exif ? getExifInsight(exif) : null;

  return (
    <div className="space-y-2">
      {/* Compact header + bar in one row */}
      <div className="flex items-center gap-3">
        <span className="font-display text-base text-ink shrink-0">LIGHT</span>
        <div className="relative flex-1 h-4 border-2 border-ink rounded-sm overflow-hidden">
          <div className="absolute inset-0" style={{ background: 'linear-gradient(to right, #1a1a2e, #6b7280, #e5e7eb, #fff)' }} />
          <div className="absolute top-0 bottom-0 border-x border-good/50" style={{ left: '35%', width: '30%' }} />
          <div className="absolute top-0 bottom-0 w-1 bg-blast border-x border-ink" style={{ left: `${position}%` }} />
        </div>
        <span className={`font-display text-base shrink-0 ${color}`}>{text.toUpperCase()}</span>
      </div>

      {/* Assessment */}
      <p className="font-body text-sm text-ink">{assessment}</p>

      {/* EXIF insight callout — only if we have something specific */}
      {insight && (
        <div className="border-l-4 border-mid bg-mid/10 px-3 py-2">
          <p className="font-body text-xs text-ink">{insight}</p>
        </div>
      )}

      {/* One tip */}
      {tips[0] && (
        <p className="font-body text-sm text-ink/80 flex gap-2">
          <span className="text-mid font-bold shrink-0">→</span>
          {tips[0]}
        </p>
      )}
    </div>
  );
}
