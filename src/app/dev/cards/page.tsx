'use client';

import { notFound } from 'next/navigation';
import VisualCard from '@/components/roast/VisualCard';
import MoveDiagram from '@/components/roast/MoveDiagram';
import FramingDiagram from '@/components/roast/FramingDiagram';
import type { RoastVisual } from '@/lib/claude';

// Every visual fix card on one photo (local development only), for design review
const SRC = '/ftue/840722e387.jpg';
const ALL: RoastVisual[] = [
  { for: 0, type: 'spot', points: [[0.15, 0.2], [0.85, 0.15]] },
  { for: 0, type: 'level', deg: -4 },
  { for: 0, type: 'exposure', ev: 1, at: [0.5, 0.7] },
  { for: 0, type: 'light', from: 'behind', target: [0.45, 0.68], action: 'turn' },
  { for: 0, type: 'colour', warmth: 0.6, sat: -0.3 },
  { for: 0, type: 'steady', now: '1/12s', try: '1/125s' },
];
export default function Cards() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <div className="min-h-dvh px-5 py-5 flex flex-col gap-3">
    <h1 className="font-body font-black text-2xl">Visual fix cards</h1>
    <MoveDiagram move={{ action: 'crouch', dir: 'down', target: [0.5, 0.75] }} photoUrl={SRC} />
    <FramingDiagram frame={{ crop: [0.15, 0.16, 0.72, 0.8], technique: 'fill the frame', why: 'Cuts the distant shoreline.' }} photoUrl={SRC} />
    {ALL.map((v, i) => <VisualCard key={i} v={v} photoUrl={SRC} />)}
  </div>;
}
