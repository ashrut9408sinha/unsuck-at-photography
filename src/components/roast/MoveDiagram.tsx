'use client';

import type { RoastMove } from '@/lib/claude';

// "Move your camera like this": your own photo in a square, with a viewfinder frame that moves the way
// you should (step left → the frame slides left, get closer → it tightens, level it → it rotates).
// Drawn from ~30 tokens of model output, no image generation.

export function moveLabel(m: RoastMove): string {
  switch (m.action) {
    case 'step': return m.dir === 'left' || m.dir === 'right' ? `Step ${m.dir}` : 'Step aside';
    case 'crouch': return 'Crouch lower';
    case 'rise': return 'Shoot from higher';
    case 'closer': return 'Get closer';
    case 'back': return 'Step back';
    case 'tilt': return m.dir === 'up' ? 'Tilt up' : m.dir === 'down' ? 'Tilt down' : 'Re-aim';
    case 'rotate': return 'Level the frame';
    case 'wait': return 'Wait a beat';
    case 'edit': return 'Fix it in the edit';
  }
}

function frameAnim(m: RoastMove): { cls: string; vars: Record<string, string> } {
  const side = m.dir === 'left' ? -1 : 1;
  switch (m.action) {
    case 'step': return { cls: 'mv-x', vars: { '--dx': `${22 * side}px` } };
    case 'crouch': return { cls: 'mv-y', vars: { '--dy': '16px' } };
    case 'rise': return { cls: 'mv-y', vars: { '--dy': '-16px' } };
    case 'tilt': return { cls: 'mv-y', vars: { '--dy': m.dir === 'down' ? '16px' : '-16px' } };
    case 'closer': return { cls: 'mv-s', vars: { '--s': '0.7' } };
    case 'back': return { cls: 'mv-s', vars: { '--s': '1.28' } };
    case 'rotate': return { cls: 'mv-r', vars: { '--r': m.dir === 'ccw' ? '-7deg' : '7deg' } };
    default: return { cls: 'mv-pulse', vars: {} };
  }
}

const ZOOM = 1.3; // the photo is drawn larger than the box so the frame has room to move

export default function MoveDiagram({ move, photoUrl }: { move: RoastMove; photoUrl: string }) {
  const a = frameAnim(move);
  const [tx, ty] = move.target;
  const ringLeft = 50 + (tx - 0.5) * 100 * ZOOM, ringTop = 50 + (ty - 0.5) * 100 * ZOOM;

  return (
    <div className="flex items-center gap-3.5 bg-ink/[0.05] rounded-2xl p-2.5 pr-4">
      <div className="relative w-[120px] h-[120px] shrink-0 overflow-hidden rounded-xl bg-ink/10" role="img" aria-label={`${moveLabel(move)}: the frame shows where your shot should go`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photoUrl && <img src={photoUrl} alt="" className="absolute inset-0 w-full h-full object-cover" style={{ transform: `scale(${ZOOM})` }} />}
        <span className="absolute w-5 h-5 -ml-2.5 -mt-2.5 rounded-full border-2 border-blast mv-photo-ring" style={{ left: `${ringLeft}%`, top: `${ringTop}%` }} aria-hidden="true" />
        {move.action === 'edit' ? (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-ink/40" aria-hidden="true">
            {[0, 1].map(i => <span key={i} className="relative w-16 h-[3px] bg-panel/50 rounded"><span className="absolute -top-[4px] w-[11px] h-[11px] rounded-full bg-blast mv mv-x" style={{ left: i ? '60%' : '25%', ['--dx' as string]: i ? '-10px' : '12px' }} /></span>)}
          </span>
        ) : (
          // The viewfinder: everything outside it is dimmed, and it moves the way you should
          <span
            className={`absolute left-[18%] top-[18%] w-[64%] h-[64%] rounded-[3px] border-2 border-on-scrim mv ${a.cls}`}
            style={{ ...a.vars, boxShadow: '0 0 0 200px rgba(22,19,15,.5)' } as React.CSSProperties}
            aria-hidden="true"
          >
            <span className="absolute -top-[2px] -left-[2px] w-3 h-3 border-t-[3px] border-l-[3px] border-blast" />
            <span className="absolute -bottom-[2px] -right-[2px] w-3 h-3 border-b-[3px] border-r-[3px] border-blast" />
          </span>
        )}
      </div>
      <div className="min-w-0">
        <p className="font-body font-black text-[15px] leading-tight">{moveLabel(move)}</p>
        <p className="font-body text-xs text-ink/55 leading-snug mt-1">
          {move.action === 'edit' ? 'This one is fixable after you shoot.' : 'Move your camera so the frame lands here, then shoot again.'}
        </p>
      </div>
    </div>
  );
}

// The same target, marked on the photo itself
export function TargetRing({ move }: { move: RoastMove }) {
  return (
    <span
      className="absolute w-10 h-10 -ml-5 -mt-5 rounded-full border-2 border-blast pointer-events-none mv-photo-ring"
      style={{ left: `${move.target[0] * 100}%`, top: `${move.target[1] * 100}%` }}
      aria-hidden="true"
    />
  );
}
