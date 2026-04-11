export function cn(...classes: (string | undefined | false | null)[]): string {
  return classes.filter(Boolean).join(' ');
}

export function scoreColor(score: number): string {
  if (score >= 8) return 'text-good';
  if (score >= 5) return 'text-mid';
  return 'text-danger';
}

export function scoreBg(score: number): string {
  if (score >= 8) return 'bg-good';
  if (score >= 5) return 'bg-mid';
  return 'bg-danger';
}

export function exposureLabel(label: string): { text: string; color: string } {
  switch (label) {
    case 'underexposed': return { text: 'Too Dark', color: 'text-blue' };
    case 'overexposed': return { text: 'Too Bright', color: 'text-danger' };
    case 'good': return { text: 'Just Right', color: 'text-good' };
    default: return { text: 'Unknown', color: 'text-ink' };
  }
}

