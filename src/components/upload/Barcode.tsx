export default function Barcode() {
  // Alternating widths: even index = bar (ink), odd index = space (transparent)
  const units = [3, 1, 1, 2, 2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 1, 2, 1, 3, 1, 2, 3, 1, 2, 1, 2, 1, 3, 1];
  const SCALE = 1.5;
  return (
    <div className="flex flex-col items-end gap-0.5 text-ink" aria-hidden="true">
      <div className="flex items-stretch h-5">
        {units.map((w, i) => (
          <div
            key={i}
            style={{
              width: `${w * SCALE}px`,
              background: i % 2 === 0 ? 'currentColor' : 'transparent',
            }}
          />
        ))}
      </div>
      <span className="font-body font-black text-[8px] tracking-[0.18em] uppercase text-ink/60 leading-none">
        UNSUCK 001
      </span>
    </div>
  );
}
