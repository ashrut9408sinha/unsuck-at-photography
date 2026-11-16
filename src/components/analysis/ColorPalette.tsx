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
        <span className="font-body text-xs text-ink/40 uppercase tracking-widest">Color story</span>
        <span className="font-body text-sm italic text-ink/60">{mood}</span>
      </div>

      {/* Circular swatches */}
      <div className="flex gap-2">
        {colors.dominant.map((hex, i) => (
          <div
            key={i}
            className="w-10 h-10 rounded-full border-2 border-ink/10 shrink-0"
            style={{ backgroundColor: hex }}
            aria-label={hex}
          />
        ))}
      </div>

      <p className="font-body text-sm text-ink/70 leading-snug">{harmonyAssessment}</p>

      {tips[0] && (
        <p className="font-body text-sm text-ink/60 leading-snug">
          <span className="text-blast font-semibold mr-1">→</span>
          {tips[0]}
        </p>
      )}
    </div>
  );
}
