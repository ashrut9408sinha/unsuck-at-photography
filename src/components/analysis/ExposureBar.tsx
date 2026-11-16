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
    return `Shutter at ${shutterSpeed} — below 1/60s and camera shake creeps in.`;
  }
  if (iso && iso > 3200) {
    return `ISO ${iso} is deep in low-light territory. That grain? The camera doing its desperate best.`;
  }
  if (iso && iso > 1600) {
    return `ISO ${iso} — medium-high. Acceptable indoors, but try finding a brighter spot first.`;
  }
  if (aperture && aperture > 11) {
    return `f/${aperture} barely lets light in. Fine for landscapes, harsh everywhere else.`;
  }
  if (aperture && aperture <= 1.8) {
    return `f/${aperture} is wide open. Beautiful blurry background, but the focus window is razor thin.`;
  }
  return null;
}

export default function ExposureBar({ label, assessment, tips, exif }: ExposureBarProps) {
  const { text, color } = exposureLabel(label);
  const position = POSITIONS[label];
  const insight = exif ? getExifInsight(exif) : null;

  return (
    <div className="space-y-2.5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="font-body font-black text-sm text-ink uppercase tracking-widest">Light</span>
        <span className={`font-body font-black text-xs uppercase tracking-wide ${color}`}>{text}</span>
      </div>

      {/* Gradient bar with orange dot */}
      <div className="relative h-2 rounded-full overflow-visible" style={{ background: 'linear-gradient(to right, #26314a, #8a93a3, #e7e2d6, #fff)' }}>
        <div
          className="absolute -top-1 w-4 h-4 rounded-full bg-blast border-2 border-ink"
          style={{ left: `calc(${position}% - 8px)` }}
          aria-hidden="true"
        />
      </div>

      {/* Assessment */}
      <p className="font-body text-sm text-ink/70">{assessment}</p>

      {insight && (
        <div className="border-l-2 border-blast pl-3">
          <p className="font-body text-xs text-ink/60">{insight}</p>
        </div>
      )}

      {tips[0] && (
        <p className="font-body text-sm text-ink/60">
          <span className="text-blast font-black mr-1">→</span>
          {tips[0]}
        </p>
      )}
    </div>
  );
}
