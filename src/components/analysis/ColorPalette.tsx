import { ColorInfo } from '@/types';

interface ColorPaletteProps {
  colors: ColorInfo;
  harmonyAssessment: string;
  mood: string;
  tips: string[];
}

const HARMONY_LABELS: Record<ColorInfo['harmony'], string> = {
  analogous: 'Similar tones — cozy vibe',
  complementary: 'Opposite colors — lots of pop',
  triadic: 'Three-way mix — lively!',
  monochromatic: 'One color family — clean and calm',
  mixed: 'Mix of everything',
};

export default function ColorPalette({ colors, harmonyAssessment, mood, tips }: ColorPaletteProps) {
  const satPct = Math.round(colors.saturation * 100);
  const highlightPct = Math.round(colors.highlightRatio * 100);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-display text-lg text-ink">COLOR STORY</span>
        <span className="font-body text-sm italic text-ink/70">{mood}</span>
      </div>

      {/* Color swatches */}
      <div className="flex gap-1 h-12 border-2 border-ink overflow-hidden rounded-sm">
        {colors.dominant.map((hex, i) => (
          <div
            key={i}
            className="flex-1"
            style={{ backgroundColor: hex }}
            title={hex}
          />
        ))}
      </div>

      {/* Harmony label */}
      <div className="font-body text-sm bg-blast/30 border border-ink/20 px-3 py-1.5 rounded-sm">
        <span className="font-bold">Color type: </span>
        {HARMONY_LABELS[colors.harmony]}
      </div>

      {/* Mini stats */}
      <div className="flex gap-3 text-sm font-body">
        <div className="flex-1">
          <div className="text-ink/60 text-xs mb-1">RICHNESS</div>
          <div className="h-2 bg-ink/10 border border-ink/20 rounded-full overflow-hidden">
            <div
              className="h-full bg-mid rounded-full"
              style={{ width: `${satPct}%` }}
            />
          </div>
          <div className="text-xs mt-0.5 text-ink/60">{satPct}%</div>
        </div>
        <div className="flex-1">
          <div className="text-ink/60 text-xs mb-1">BLOWN OUT</div>
          <div className="h-2 bg-ink/10 border border-ink/20 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${highlightPct > 20 ? 'bg-danger' : 'bg-good'}`}
              style={{ width: `${Math.min(highlightPct * 2, 100)}%` }}
            />
          </div>
          <div className="text-xs mt-0.5 text-ink/60">{highlightPct}%</div>
        </div>
      </div>

      <p className="font-body text-sm text-ink">{harmonyAssessment}</p>

      {tips.map((tip, i) => (
        <p key={i} className="font-body text-sm text-ink/80 flex gap-2">
          <span className="text-mid font-bold shrink-0">→</span>
          {tip}
        </p>
      ))}
    </div>
  );
}
