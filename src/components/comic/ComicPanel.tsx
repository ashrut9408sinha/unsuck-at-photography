import { cn } from '@/lib/utils';

interface ComicPanelProps {
  children: React.ReactNode;
  className?: string;
  variant?: 'default' | 'yellow' | 'red' | 'green' | 'blue' | 'dark';
  noPadding?: boolean;
}

const variantStyles: Record<string, string> = {
  default: 'bg-panel',
  yellow: 'bg-blast',
  red: 'bg-danger text-white',
  green: 'bg-good text-white',
  blue: 'bg-blue text-white',
  dark: 'bg-ink text-panel',
};

export default function ComicPanel({ children, className, variant = 'default', noPadding }: ComicPanelProps) {
  return (
    <div
      className={cn(
        'border-3 border-ink rounded-sm shadow-panel',
        variantStyles[variant],
        noPadding ? '' : 'p-4',
        className
      )}
    >
      {children}
    </div>
  );
}
