interface Improvement {
  observation: string;
  fix: string;
}

interface ImprovementStepsProps {
  steps: Improvement[];
  compositionStrengths: string[];
  compositionIssues: string[];
}

const STEP_COLORS = ['bg-blast', 'bg-mid', 'bg-danger'];
const STEP_LABELS = ['FIRST', 'THEN', 'FINALLY'];

export default function ImprovementSteps({ steps, compositionStrengths, compositionIssues }: ImprovementStepsProps) {
  return (
    <div className="space-y-3">
      <h3 className="font-display text-xl text-ink">
        {steps.length} WAYS TO UNSUCK THIS SHOT
      </h3>

      {/* Composition quick hits */}
      {(compositionStrengths.length > 0 || compositionIssues.length > 0) && (
        <div className="grid grid-cols-2 gap-2">
          {compositionStrengths.slice(0, 1).map((s, i) => (
            <div key={i} className="border-2 border-good bg-good/10 px-3 py-2 text-xs font-body">
              <span className="font-bold text-good block mb-0.5">DOING WELL</span>
              {s}
            </div>
          ))}
          {compositionIssues.slice(0, 1).map((s, i) => (
            <div key={i} className="border-2 border-danger bg-danger/10 px-3 py-2 text-xs font-body">
              <span className="font-bold text-danger block mb-0.5">NEEDS WORK</span>
              {s}
            </div>
          ))}
        </div>
      )}

      {/* Steps */}
      <div className="space-y-3">
        {steps.map((step, i) => (
          <div key={i} className="flex gap-3 items-start">
            <div
              className={`${STEP_COLORS[i] ?? 'bg-ink'} border-2 border-ink font-display text-xs text-ink shrink-0 px-2 py-1 min-w-[52px] text-center mt-0.5`}
            >
              {STEP_LABELS[i] ?? `STEP ${i + 1}`}
            </div>
            <div className="space-y-1.5 flex-1">
              <div>
                <span className="font-display text-xs text-ink/40 tracking-wider">I SEE</span>
                <p className="font-body text-sm text-ink/70 leading-snug">{step.observation}</p>
              </div>
              <div>
                <span className="font-display text-xs text-ink/40 tracking-wider">FIX IT</span>
                <p className="font-body text-sm text-ink font-semibold leading-snug">{step.fix}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
