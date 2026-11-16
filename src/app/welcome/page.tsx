'use client';

import Link from 'next/link';
import { track } from '@/lib/track';
import { useEffect, useRef, useState } from 'react';
import { Logo, btnPrimary } from '@/components/ui/kit';
import ThemeToggle from '@/components/ui/ThemeToggle';
import MoveDiagram from '@/components/roast/MoveDiagram';
import FramingDiagram from '@/components/roast/FramingDiagram';
import { FTUE_SHOTS, FtueShot } from '@/lib/ftue';

const INTRO_KEY = 'unsuck_intro_seen';

// Adds .in when the element scrolls into view (once). Everything animated here is transform/opacity/clip-path.
function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setInView(true); io.disconnect(); } }, { threshold: 0.25 });
    io.observe(el); return () => io.disconnect();
  }, []);
  return [ref, inView] as const;
}

function Words({ text, on }: { text: string; on: boolean }) {
  if (!on) return <span className="opacity-0">{text}</span>;
  return <>{text.split(' ').map((w, i) => <span key={i} className="blur-word" style={{ animationDelay: `${i * 55}ms` }}>{w}&nbsp;</span>)}</>;
}

function Shot({ s, n }: { s: FtueShot; n: number }) {
  const [ref, on] = useReveal<HTMLElement>();
  return (
    <section ref={ref} className="flex flex-col gap-3.5 py-8 border-t-2 border-dotted border-ink/25">
      <p data-reveal className={`font-body font-black text-[10px] tracking-[0.12em] uppercase text-ink/45 ${on ? 'in' : ''}`}>Shot {n} of {FTUE_SHOTS.length}</p>
      <div className="relative overflow-hidden bg-ink/10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img data-reveal-photo src={s.src} alt="" loading="lazy" className={`w-full max-h-[56dvh] object-cover ${on ? 'in' : ''}`} />
        <span className={`absolute left-3 bottom-3 bg-ink text-panel px-3.5 py-2 flex items-baseline gap-1 ${on ? 'pop-in' : 'opacity-0'}`} style={{ animationDelay: '700ms' }}>
          <span className="font-body font-black text-[30px] leading-none">{s.score.toFixed(1)}</span><span className="font-body text-xs text-panel/60">/10</span>
        </span>
      </div>
      <p className="font-display text-[19px] leading-snug" style={{ fontWeight: 500 }}><Words text={s.roast} on={on} /></p>
      <div data-reveal className={`border-l-[3px] border-blast pl-3 py-0.5 ${on ? 'in' : ''}`} style={{ transitionDelay: '500ms' }}>
        <p className="font-body font-black text-[9px] tracking-[0.12em] uppercase text-blast mb-1">What would make it better{s.concept ? ` · ${s.concept}` : ''} →</p>
        <p className="font-display italic text-sm leading-snug text-ink/70" style={{ fontWeight: 500 }}>{s.fix}</p>
        {s.more.map((m, i) => <p key={i} className="font-body text-[13px] leading-snug text-ink/65 mt-2"><strong className="text-ink">{m.concept}:</strong> {m.fix}</p>)}
      </div>
      {s.move && <div data-reveal className={on ? 'in' : ''} style={{ transitionDelay: '650ms' }}><MoveDiagram move={s.move} photoUrl={s.src} /></div>}
      {s.frame && <div data-reveal className={on ? 'in' : ''} style={{ transitionDelay: '780ms' }}><FramingDiagram frame={s.frame} photoUrl={s.src} /></div>}
    </section>
  );
}

// First visit: a one-pager that shows the Judge on real, good photos, then hands over to Add your shot.
export default function WelcomePage() {
  const [heroRef, heroOn] = useReveal<HTMLDivElement>();
  useEffect(() => { track('welcome_view'); }, []);
  const markSeen = (how: 'welcome_start' | 'welcome_skip') => { track(how); try { localStorage.setItem(INTRO_KEY, '1'); } catch { /* private mode */ } };

  return (
    <div className="min-h-dvh px-5 pt-5 pb-28">
      <div className="flex items-center justify-between mb-10">
        <Logo href={null} />
        <div className="flex items-center gap-2"><ThemeToggle /><Link href="/" onClick={() => markSeen('welcome_skip')} className="h-8 px-3.5 rounded-full border-2 border-ink/30 flex items-center font-body font-black text-[10px] tracking-[0.1em] uppercase text-ink/70">Skip</Link></div>
      </div>

      <div ref={heroRef} className="mb-6">
        <h1 data-reveal className={`font-body font-black leading-[0.95] tracking-tight mb-4 ${heroOn ? 'in' : ''}`} style={{ fontSize: 'clamp(40px, 12vw, 52px)' }}>
          Every photo<br />can suck less.
        </h1>
        <p data-reveal className={`font-display text-lg leading-snug text-ink/75 ${heroOn ? 'in' : ''}`} style={{ fontWeight: 500, transitionDelay: '150ms' }}>
          These are four of my favourite shots. I gave them to the Judge anyway. Here’s what it said, and exactly how to shoot them better.
        </p>
        <p data-reveal className={`font-body font-black text-[11px] tracking-[0.12em] uppercase text-ink/45 mt-3 ${heroOn ? 'in' : ''}`} style={{ transitionDelay: '300ms' }}>— Ashrut, who made this</p>
      </div>

      {FTUE_SHOTS.map((s, i) => <Shot key={s.id} s={s} n={i + 1} />)}

      <section className="py-8 border-t-2 border-dotted border-ink/25 flex flex-col gap-3">
        <p className="font-body font-black text-[26px] leading-tight tracking-tight">Your turn.</p>
        <p className="font-body text-sm text-ink/65 leading-snug">Add a shot, then battle a friend’s, compare two of yours, or just get roasted. Every round sharpens your stats.</p>
      </section>

      {/* Always one tap away */}
      <div className="fixed inset-x-0 bottom-0 px-5 pb-5 pt-8 bg-gradient-to-t from-panel via-panel/90 to-transparent">
        <div className="max-w-lg mx-auto">
          <Link href="/" onClick={() => markSeen('welcome_start')} className={btnPrimary}>＋ Add your first shot</Link>
        </div>
      </div>
    </div>
  );
}
