'use client';

import { useEffect, useRef, useState } from 'react';

interface SwipeActionProps {
  label: string;
  // Runs inside the pointer/click handler, so it may open the share sheet or write the clipboard
  onComplete: () => void;
  tone?: 'primary' | 'secondary';
  disabled?: boolean;
  busyLabel?: string;
  busy?: boolean;
  nudge?: boolean;
}

const DONE_AT = 0.82; // fraction of the track the knob must cross

// Swipe-to-act: drag the knob to the end. The knob nudges back and forth until touched.
// Keyboard and screen-reader users press it like a button: same action.
export default function SwipeAction({ label, onComplete, tone = 'primary', disabled, busy, busyLabel, nudge = true }: SwipeActionProps) {
  const track = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLButtonElement>(null);
  // The live finger position. State lags behind fast pointer events, so completion reads this, not state.
  const drag = useRef<{ x0: number; max: number; moved: boolean; x: number } | null>(null);
  const [x, setX] = useState(0);
  const [touched, setTouched] = useState(false);
  const [settling, setSettling] = useState(false);
  const [maxX, setMaxX] = useState(1);
  const suppressClick = useRef(false);

  const primary = tone === 'primary';
  const h = primary ? 60 : 52;
  const pad = 4;
  const knobSize = h - pad * 2;

  const finish = () => {
    if (disabled || busy) return;
    onComplete();
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (disabled || busy || !track.current) return;
    setTouched(true);
    setSettling(false);
    const max = track.current.clientWidth - knobSize - pad * 2;
    drag.current = { x0: e.clientX - x, max, moved: false, x };
    setMaxX(Math.max(1, max));
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const nx = Math.min(d.max, Math.max(0, e.clientX - d.x0));
    if (Math.abs(nx) > 4) d.moved = true;
    d.x = nx;
    setX(nx);
  };

  const onPointerUp = () => {
    const d = drag.current; drag.current = null; if (!d) return;
    if (d.moved) suppressClick.current = true;
    setSettling(true);
    if (d.x >= d.max * DONE_AT) {
      setX(d.max);
      finish(); // still inside the gesture: share sheet and clipboard are allowed
      setTimeout(() => setX(0), 700);
    } else {
      setX(0);
    }
  };

  const progress = x / maxX;

  // iPhone Safari: claim the touch the moment it lands on the slider, so page scrolling and Safari's
  // edge "swipe back" gesture can't take over the drag (React's touch handlers are passive, so this is native)
  useEffect(() => {
    const el = track.current; if (!el) return;
    const stop = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
    el.addEventListener('touchstart', stop, { passive: false });
    el.addEventListener('touchmove', stop, { passive: false });
    return () => { el.removeEventListener('touchstart', stop); el.removeEventListener('touchmove', stop); };
  }, []);

  return (
    <div
      ref={track}
      style={{ height: h, touchAction: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
      className={`relative w-full rounded-full select-none touch-none overflow-hidden ${primary ? 'bg-blast' : 'border border-ink/35'} ${disabled ? 'opacity-40' : ''}`}
    >
      {/* Fill that follows the knob */}
      <div className={`absolute inset-y-0 left-0 rounded-full ${primary ? 'bg-ink/15' : 'bg-ink/[0.06]'}`}
        style={{ width: x + knobSize + pad * 2, transition: settling ? 'width .45s cubic-bezier(.2,.9,.25,1)' : 'none' }} aria-hidden="true" />
      <span
        className={`absolute inset-0 flex items-center justify-center font-body font-black uppercase tracking-wide pointer-events-none ${primary ? 'text-base text-on-blast' : 'text-sm text-ink'}`}
        style={{ paddingLeft: knobSize, opacity: 1 - Math.min(1, progress * 1.6) }}
      >
        {busy ? busyLabel ?? 'One sec…' : label}
      </span>
      <button
        ref={knob}
        type="button"
        aria-label={label}
        disabled={disabled || busy}
        onPointerDown={e => { e.preventDefault(); onPointerDown(e); }}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } finish(); }}
        className={`absolute top-1 left-1 rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-offset-2 ${primary ? 'bg-ink text-panel' : 'bg-ink text-panel'} ${nudge && !touched && !busy ? 'motion-safe:animate-[nudge_2.6s_cubic-bezier(.45,0,.2,1)_infinite]' : ''}`}
        style={{
          width: knobSize, height: knobSize, touchAction: 'none',
          transform: `translate3d(${x}px,0,0)`,
          transition: settling ? 'transform .45s cubic-bezier(.2,.9,.25,1)' : 'none',
        }}
      >
        {busy ? (
          <span className="w-4 h-4 rounded-full border-2 border-panel/40 border-t-panel animate-spin" aria-hidden="true" />
        ) : (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        )}
      </button>
    </div>
  );
}
