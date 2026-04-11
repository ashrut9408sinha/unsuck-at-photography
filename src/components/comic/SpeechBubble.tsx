import { cn } from '@/lib/utils';

interface SpeechBubbleProps {
  text: string;
  className?: string;
  variant?: 'speech' | 'thought' | 'shout';
}

export default function SpeechBubble({ text, className, variant = 'speech' }: SpeechBubbleProps) {
  return (
    <div className={cn('relative', className)}>
      <div
        className={cn(
          'border-3 border-ink bg-panel p-4 relative',
          variant === 'shout' ? 'bg-blast' : 'bg-panel',
          // Jagged edges for shout via clip-path simulation
          variant === 'shout' ? 'rounded-none' : 'rounded-lg'
        )}
      >
        <p className={cn(
          'font-body leading-snug',
          variant === 'shout' ? 'text-ink font-bold text-lg' : 'text-ink text-base'
        )}>
          {text}
        </p>
      </div>
      {/* Tail */}
      <div className="absolute -bottom-3 left-8 w-0 h-0"
        style={{
          borderLeft: '12px solid transparent',
          borderRight: '0px solid transparent',
          borderTop: '14px solid #0D0D0D',
        }}
      />
      <div className="absolute -bottom-2 left-9 w-0 h-0"
        style={{
          borderLeft: '10px solid transparent',
          borderRight: '0px solid transparent',
          borderTop: '12px solid',
          borderTopColor: variant === 'shout' ? '#FFE000' : '#FFF9E6',
        }}
      />
    </div>
  );
}
