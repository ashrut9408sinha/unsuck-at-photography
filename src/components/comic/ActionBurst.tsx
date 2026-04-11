import { cn } from '@/lib/utils';

interface ActionBurstProps extends React.HTMLAttributes<HTMLSpanElement> {
  word: string;
  size?: 'sm' | 'md' | 'lg';
  color?: 'yellow' | 'red' | 'green' | 'blue';
}

const sizeStyles = {
  sm: 'text-2xl px-3 py-1',
  md: 'text-4xl px-4 py-2',
  lg: 'text-6xl px-6 py-3',
};

const colorStyles = {
  yellow: 'bg-blast text-ink',
  red: 'bg-danger text-white',
  green: 'bg-good text-white',
  blue: 'bg-blue text-white',
};

export default function ActionBurst({ word, className, size = 'md', color = 'yellow', ...rest }: ActionBurstProps) {
  return (
    <span
      {...rest}
      className={cn(
        'font-display inline-block border-3 border-ink shadow-burst',
        '-rotate-2',
        sizeStyles[size],
        colorStyles[color],
        className
      )}
    >
      {word}
    </span>
  );
}
