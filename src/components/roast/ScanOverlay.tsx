'use client';

// "The Judge is looking": a soft light sweeps over the photo while a model works.
// Laid over any photo box (the parent must be relative + overflow-hidden).
export default function ScanOverlay({ label = 'The Judge is looking…', caption = true }: { label?: string; caption?: boolean }) {
  return (
    <>
      <div className="absolute inset-0 bg-scrim/10 pointer-events-none" aria-hidden="true" />
      <div className="absolute inset-x-0 h-24 bg-gradient-to-b from-transparent via-on-scrim/45 to-transparent pointer-events-none motion-safe:animate-[scan_1.8s_ease-in-out_infinite]" aria-hidden="true" />
      <div className="absolute inset-0 pointer-events-none scan-corners" aria-hidden="true" />
      {caption && (
        <div className="absolute inset-x-0 bottom-0 p-3.5 bg-gradient-to-t from-scrim/80 to-transparent pointer-events-none">
          <p className="font-body font-black text-[11px] tracking-[0.12em] uppercase text-on-scrim/85" role="status">{label}</p>
        </div>
      )}
    </>
  );
}
