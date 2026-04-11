import { exposureLabel } from '@/lib/utils';

interface ExposureBarProps {
  label: 'underexposed' | 'good' | 'overexposed' | 'unknown';
  assessment: string;
  tips: string[];
}

const POSITIONS = {
  underexposed: 15,
  good: 50,
  overexposed: 85,
  unknown: 50,
};

export default function ExposureBar({ label, assessment, tips }: ExposureBarProps) {
  const { text, color } = exposureLabel(label);
  const position = POSITIONS[label];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-display text-lg text-ink">BRIGHTNESS</span>
        <span className={`font-display text-lg ${color}`}>{text.toUpperCase()}</span>
      </div>

      {/* Exposure bar */}
      <div className="relative h-6 border-2 border-ink rounded-sm overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background: 'linear-gradient(to right, #1a1a2e, #4a4e69, #9a8c98, #f2e9e4, #fff)',
          }}
        />
        {/* Ideal zone */}
        <div className="absolute top-0 bottom-0 border-x-2 border-good/60" style={{ left: '35%', width: '30%' }} />
        {/* Marker */}
        <div
          className="absolute top-0 bottom-0 w-1 bg-blast border-x border-ink transition-all"
          style={{ left: `${position}%` }}
        />
        <div className="absolute inset-0 flex items-center justify-between px-2 pointer-events-none">
          <span className="text-white text-xs font-display opacity-70">DARK</span>
          <span className="text-ink text-xs font-display opacity-70">BRIGHT</span>
        </div>
      </div>

      <p className="font-body text-sm text-ink">{assessment}</p>

      {tips.length > 0 && (
        <div className="space-y-1">
          {tips.map((tip, i) => (
            <p key={i} className="font-body text-sm text-ink/80 flex gap-2">
              <span className="text-mid font-bold shrink-0">→</span>
              {tip}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
