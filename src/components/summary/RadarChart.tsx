interface RadarChartProps {
  scores: {
    composition: number;
    exposure: number;
    color: number;
    sharpness: number;
    creativity: number;
  };
  // Earlier shape, drawn as a dashed outline so the change is visible
  before?: RadarChartProps['scores'];
}

const LABELS = ['COMPOSITION', 'EXPOSURE', 'COLOR', 'SHARPNESS', 'CREATIVITY'];
const KEYS: (keyof RadarChartProps['scores'])[] = ['composition', 'exposure', 'color', 'sharpness', 'creativity'];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

export default function RadarChart({ scores, before }: RadarChartProps) {
  const cx = 100, cy = 100, maxR = 75;
  const n = KEYS.length;
  const angleStep = 360 / n;

  const points = KEYS.map((key, i) => {
    const r = (scores[key] / 10) * maxR;
    return polarToCartesian(cx, cy, r, i * angleStep);
  });

  const gridLevels = [0.25, 0.5, 0.75, 1].map(level => {
    const r = level * maxR;
    return KEYS.map((_, i) => polarToCartesian(cx, cy, r, i * angleStep));
  });

  const polygonPoints = points.map(p => `${p.x},${p.y}`).join(' ');

  const labelPositions = KEYS.map((_, i) => {
    const r = maxR + 18;
    return polarToCartesian(cx, cy, r, i * angleStep);
  });

  return (
    <svg viewBox="0 0 200 200" className="w-full max-w-xs mx-auto">
      {/* Grid rings */}
      {gridLevels.map((ring, ri) => (
        <polygon
          key={ri}
          points={ring.map(p => `${p.x},${p.y}`).join(' ')}
          fill="none"
          stroke="#16130F"
          strokeWidth="0.5"
          strokeOpacity={0.15}
        />
      ))}

      {/* Axis lines */}
      {KEYS.map((_, i) => {
        const outer = polarToCartesian(cx, cy, maxR, i * angleStep);
        return (
          <line
            key={i}
            x1={cx} y1={cy}
            x2={outer.x} y2={outer.y}
            stroke="#16130F"
            strokeWidth="0.5"
            strokeOpacity={0.2}
          />
        );
      })}

      {/* Previous shape — dashed ink outline */}
      {before && (
        <polygon
          points={KEYS.map((key, i) => {
            const p = polarToCartesian(cx, cy, ((before[key] ?? 0) / 10) * maxR, i * angleStep);
            return `${p.x},${p.y}`;
          }).join(' ')}
          fill="none"
          stroke="#16130F"
          strokeOpacity={0.45}
          strokeWidth={1.2}
          strokeDasharray="3 2.5"
        />
      )}

      {/* Score polygon — orange fill */}
      <polygon
        points={polygonPoints}
        fill="#E14A1E"
        fillOpacity={0.25}
        stroke="#E14A1E"
        strokeWidth={2}
      />

      {/* Score dots */}
      {points.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={3.5} fill="#E14A1E" />
      ))}

      {/* Labels */}
      {KEYS.map((key, i) => {
        const lp = labelPositions[i];
        return (
          <text
            key={i}
            x={lp.x}
            y={lp.y}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={7}
            fontFamily="var(--font-archivo), sans-serif"
            fill="#16130F"
            fillOpacity={0.5}
            letterSpacing="0.3"
          >
            {LABELS[i]} {scores[key].toFixed(1)}
          </text>
        );
      })}
    </svg>
  );
}
