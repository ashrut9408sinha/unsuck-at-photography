'use client';

import { useEffect, useRef, useState } from 'react';
import { Intent, TriageQuestion } from '@/types';
import { cn } from '@/lib/utils';

interface IntentModalProps {
  questions: TriageQuestion[];
  onSkip: () => void;
  onSubmit: (intent: Intent) => void;
}

export default function IntentModal({ questions, onSkip, onSubmit }: IntentModalProps) {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSkip();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSkip]);

  const setAnswer = (idx: number, value: string) => {
    setAnswers(prev => ({ ...prev, [idx]: prev[idx] === value ? '' : value }));
  };

  const handleGo = () => {
    const collected: Intent['answers'] = questions
      .map((q, i) => ({ question: q.text, answer: answers[i] ?? '' }))
      .filter(a => a.answer.length > 0);
    onSubmit({ answers: collected });
  };

  const answeredCount = Object.values(answers).filter(Boolean).length;
  const label = answeredCount === 0
    ? 'ROAST IT ANYWAY'
    : answeredCount === questions.length
      ? 'GOT IT — ROAST ME'
      : 'ROAST WITH WHAT I GAVE YOU';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/50 backdrop-blur-sm px-4 py-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="intent-title"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-md bg-panel border border-ink/20 p-6 focus:outline-none my-auto rounded-sm shadow-panel-lg"
      >
        <div className="flex items-start justify-between gap-3 mb-5">
          <div>
            <p className="font-body text-xs text-ink/40 tracking-widest uppercase mb-1">Quick check</p>
            <h2 id="intent-title" className="font-display text-2xl text-ink font-bold leading-tight">
              {questions.length === 1 ? 'One question' : questions.length === 2 ? 'Two quick questions' : 'Three quick questions'}
            </h2>
            <p className="font-body text-xs text-ink/50 mt-1">
              So we don&apos;t roast you for something you meant to do.
            </p>
          </div>
          <button
            onClick={onSkip}
            className="font-body text-sm text-ink/40 hover:text-ink underline underline-offset-2 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blast shrink-0 transition-colors"
            aria-label="Skip questions"
          >
            skip
          </button>
        </div>

        {questions.map((q, i) => (
          <section key={i} className="mb-5">
            <p className="font-body text-sm text-ink mb-3 leading-snug">{q.text}</p>
            <div className="flex flex-wrap gap-2">
              {q.options.map((opt) => {
                const on = answers[i] === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setAnswer(i, opt)}
                    aria-pressed={on}
                    className={cn(
                      'font-body text-sm rounded-full px-4 py-1.5 border transition-colors touch-manipulation focus-visible:outline focus-visible:outline-2 focus-visible:outline-blast focus-visible:outline-offset-2',
                      on
                        ? 'bg-blast text-white border-blast'
                        : 'bg-transparent text-ink border-ink/30 hover:border-ink'
                    )}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </section>
        ))}

        <button
          onClick={handleGo}
          className="w-full font-display text-lg font-bold text-white bg-blast rounded-full py-3.5 mt-2 active:opacity-80 focus-visible:outline focus-visible:outline-4 focus-visible:outline-blast focus-visible:outline-offset-2 touch-manipulation transition-opacity"
        >
          {label} →
        </button>
      </div>
    </div>
  );
}
