'use client';

import type { RoastVisual } from '@/lib/claude';

// Visual cards for fixes, drawn on the user's own photo from a few numbers the critic returns (no image generation).
// spot · level · exposure · light · colour · steady. Same shell as the camera-move and framing cards.

const pct = (n: number) => `${n * 100}%`;

function Shell({ label, title, note, children }: { label: string; title: string; note: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3.5 bg-ink/[0.05] rounded-2xl p-2.5 pr-4">
      <div className="relative w-[120px] h-[120px] shrink-0 overflow-hidden rounded-xl bg-scrim/20" role="img" aria-label={`${title}: ${note}`}>{children}</div>
      <div className="min-w-0">
        <p className="font-body font-black text-[10px] tracking-[0.12em] uppercase text-blast">{label}</p>
        <p className="font-body font-black text-[15px] leading-tight mt-0.5">{title}</p>
        <p className="font-body text-xs text-ink/55 leading-snug mt-1">{note}</p>
      </div>
    </div>
  );
}

// eslint-disable-next-line @next/next/no-img-element
const Photo = ({ src, style, className = '' }: { src: string; style?: React.CSSProperties; className?: string }) => <img src={src} alt="" className={`absolute inset-0 w-full h-full object-cover ${className}`} style={style} />;

// Before/after wipe: the edited version slides across the original and back
function Wipe({ src, filter, before = 'Before', after = 'After' }: { src: string; filter: string; before?: string; after?: string }) {
  return <>
    <Photo src={src} />
    <div className="absolute inset-0 vc-wipe" style={{ clipPath: 'inset(0 0 0 50%)' }}><Photo src={src} style={{ filter }} /></div>
    <div className="absolute top-0 bottom-0 w-[2px] bg-on-scrim vc-wipe-line" style={{ left: '50%' }} />
    <span className="absolute left-1 bottom-1 text-[8px] font-black uppercase tracking-wider bg-scrim/70 text-on-scrim px-1 rounded">{before}</span>
    <span className="absolute right-1 bottom-1 text-[8px] font-black uppercase tracking-wider bg-blast text-on-blast px-1 rounded">{after}</span>
  </>;
}

export default function VisualCard({ v, photoUrl }: { v: RoastVisual; photoUrl: string }) {
  switch (v.type) {
    case 'spot':
      return <Shell label="Spot the distraction" title={v.points.length > 1 ? `Lose these ${v.points.length}` : 'Lose this'} note="Step or crop so the circled bits leave the frame.">
        <Photo src={photoUrl} />
        {v.points.map(([x, y], i) => <span key={i} className="absolute w-8 h-8 -ml-4 -mt-4 rounded-full border-2 border-blast vc-spot" style={{ left: pct(x), top: pct(y), animationDelay: `${i * 300}ms` }}>
          <span className="absolute inset-0 m-auto w-[140%] h-[2px] bg-blast rotate-45 top-1/2 -translate-y-1/2 -left-[20%]" /></span>)}
      </Shell>;
    case 'level':
      return <Shell label="Level it" title={`Rotate ${Math.abs(v.deg).toFixed(0)}° ${v.deg > 0 ? 'clockwise' : 'anticlockwise'}`} note="Line the horizon up with the frame, in camera or in the edit.">
        <div className="absolute inset-[-12%] vc-level" style={{ ['--deg' as string]: `${v.deg}deg` }}><Photo src={photoUrl} /></div>
        <div className="absolute left-0 right-0 top-1/2 h-[2px] bg-on-scrim/80" />
      </Shell>;
    case 'exposure':
      return <Shell label="Exposure" title={v.ev > 0 ? 'Brighter' : 'Darker'} note={`Tap the dot on your screen, then slide ${v.ev > 0 ? 'up' : 'down'}.`}>
        <Wipe src={photoUrl} filter={`brightness(${(1 + v.ev * 0.35).toFixed(2)}) contrast(${v.ev < 0 ? 1.08 : 1})`} />
        <span className="absolute w-6 h-6 -ml-3 -mt-3 rounded border-2 border-[#FFD54A] mv-photo-ring" style={{ left: pct(v.at[0]), top: pct(v.at[1]) }} />
      </Shell>;
    case 'light': {
      const pos: Record<string, React.CSSProperties> = { left: { left: 4, top: '42%' }, right: { right: 4, top: '42%' }, top: { left: '44%', top: 4 }, behind: { left: '44%', top: '8%' }, front: { left: '44%', bottom: 4 } };
      const verb = v.action === 'move' ? 'Move into the light' : v.action === 'wait' ? 'Wait for better light' : v.from === 'behind' ? 'Turn them to face the light' : `Light from the ${v.from}`;
      return <Shell label="Light" title={verb} note={v.from === 'behind' ? 'The light is behind your subject: swap sides with them.' : 'Put the light on the face, not behind it.'}>
        <Photo src={photoUrl} style={{ filter: 'brightness(.8)' }} />
        <span className="absolute w-7 h-7 rounded-full bg-[#FFD54A] vc-sun" style={pos[v.from]} />
        <span className="absolute w-9 h-9 -ml-[18px] -mt-[18px] rounded-full border-2 border-[#FFD54A] mv-photo-ring" style={{ left: pct(v.target[0]), top: pct(v.target[1]) }} />
      </Shell>;
    }
    case 'colour': {
      const filter = `sepia(${Math.max(0, v.warmth) * 0.35}) hue-rotate(${v.warmth < 0 ? v.warmth * 18 : 0}deg) saturate(${(1 + v.sat * 0.45).toFixed(2)})`;
      const what = [v.warmth > 0.15 ? 'warmer' : v.warmth < -0.15 ? 'cooler' : '', v.sat < -0.15 ? 'calmer colours' : v.sat > 0.15 ? 'richer colours' : ''].filter(Boolean).join(', ');
      return <Shell label="Colour" title={what ? what[0].toUpperCase() + what.slice(1) : 'Colour'} note="Set white balance, or adjust warmth and saturation in the edit.">
        <Wipe src={photoUrl} filter={filter} />
      </Shell>;
    }
    case 'steady':
      return <Shell label="Steady shot" title={`${v.now ?? 'Too slow'} → ${v.try}`} note="Faster shutter, or brace both elbows and use burst.">
        <Photo src={photoUrl} className="vc-shake" style={{ filter: 'blur(1.2px)' }} />
        <div className="absolute inset-0 vc-steady"><Photo src={photoUrl} /></div>
        <span className="absolute left-1 top-1 text-[9px] font-black bg-scrim/70 text-on-scrim px-1.5 py-0.5 rounded">{v.now ?? 'slow'}</span>
        <span className="absolute right-1 bottom-1 text-[9px] font-black bg-blast text-on-blast px-1.5 py-0.5 rounded">{v.try}</span>
      </Shell>;
  }
}
