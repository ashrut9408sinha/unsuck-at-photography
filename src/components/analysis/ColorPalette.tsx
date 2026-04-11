import { ColorInfo } from '@/types';

interface ColorPaletteProps {
  colors: ColorInfo;
  harmonyAssessment: string;
  mood: string;
  tips: string[];
}

export default function ColorPalette({ colors, harmonyAssessment, mood, tips }: ColorPaletteProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-display text-lg text-ink">COLOR STORY</span>
        <span className="font-body text-sm italic text-ink/70">{mood}</span>
      </div>

      {/* Color swatches */}
      <div className="flex gap-1 h-12 border-2 border-ink overflow-hidden rounded-sm">
        {colors.dominant.map((hex, i) => (
          <div key={i} className="flex-1" style={{ backgroundColor: hex }} />
        ))}
      </div>

      <p className="font-body text-sm text-ink">{harmonyAssessment}</p>

      {tips[0] && (
        <p className="font-body text-sm text-ink/80 flex gap-2">
          <span className="text-mid font-bold shrink-0">→</span>
          {tips[0]}
        </p>
      )}
    </div>
  );
}
