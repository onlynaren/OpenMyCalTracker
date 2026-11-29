import type { TrendPoint } from '../engine/analytics';

export function CalorieRing({
  eaten,
  target,
  size = 64
}: {
  eaten: number;
  target: number;
  size?: number;
}) {
  const stroke = 6;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = target > 0 ? Math.min(1, Math.max(0, eaten / target)) : 0;
  const offset = circ * (1 - pct);
  const over = target > 0 && eaten > target * 1.05;

  return (
    <svg width={size} height={size} class="-rotate-90 shrink-0">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--border-strong)"
        stroke-width={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={over ? 'var(--warning)' : 'var(--accent)'}
        stroke-width={stroke}
        stroke-dasharray={circ}
        stroke-dashoffset={offset}
        stroke-linecap="round"
      />
    </svg>
  );
}

export function WeekBarChart({
  days,
  target
}: {
  days: Array<{ label: string; kcal: number; isToday?: boolean }>;
  target: number;
}) {
  const maxVal = Math.max(target * 1.15, ...days.map((d) => d.kcal), 100);
  const targetPct = Math.min(92, (target / maxVal) * 100);

  return (
    <div class="w-full pt-2">
      <div class="relative h-28 pl-10 flex items-end justify-between gap-2">
        {/* Target reference line */}
        <div
          class="absolute left-0 right-0 border-t border-dashed border-[var(--border-strong)] pointer-events-none"
          style={{ bottom: `${targetPct}%` }}
        >
          <span class="absolute left-0 -top-2.5 pr-1.5 bg-[var(--surface)] text-[11px] font-mono text-[var(--text-muted)] tabular-nums leading-none">
            {target}
          </span>
        </div>

        {days.map((d) => {
          const h = Math.max(4, Math.min(100, (d.kcal / maxVal) * 100));
          return (
            <div key={d.label} class="flex-1 flex flex-col items-center h-full justify-end relative z-10">
              <div
                class={`w-4 rounded-t-[4px] transition-[opacity,background-color] duration-150 ${
                  d.kcal === 0
                    ? 'bg-[var(--surface-raised)]'
                    : d.isToday
                      ? 'bg-[var(--accent)]'
                      : 'bg-[var(--text-muted)]'
                }`}
                style={{ height: `${d.kcal === 0 ? 4 : h}%` }}
                title={`${d.label}: ${d.kcal} kcal`}
              />
            </div>
          );
        })}
      </div>
      <div class="flex justify-between gap-2 pl-10 mt-2">
        {days.map((d) => (
          <span
            key={d.label}
            class={`flex-1 text-center text-[11px] ${
              d.isToday ? 'text-[var(--text-primary)] font-medium' : 'text-[var(--text-muted)]'
            }`}
          >
            {d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function WeightTrendChart({
  points,
  height = 160
}: {
  points: TrendPoint[];
  height?: number;
}) {
  if (points.length === 0) {
    return (
      <div class="h-32 flex items-center justify-center text-xs text-[var(--text-secondary)]">
        Log your weight in More to see trend
      </div>
    );
  }

  const w = 320;
  const padX = 32;
  const padY = 14;
  const vals = points.flatMap((p) => (p.scaleKg !== null ? [p.scaleKg, p.trendKg] : [p.trendKg]));
  const minV = Math.min(...vals) - 0.5;
  const maxV = Math.max(...vals) + 0.5;
  const span = Math.max(1, maxV - minV);

  const toX = (i: number) =>
    points.length === 1 ? (w + padX) / 2 : padX + (i / (points.length - 1)) * (w - padX - 8);
  const toY = (v: number) => height - padY - ((v - minV) / span) * (height - padY * 2);

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.trendKg).toFixed(1)}`)
    .join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${height}`} class="w-full" style={{ height: `${height}px` }}>
      {[padY, height / 2, height - padY].map((y, idx) => (
        <line
          key={idx}
          x1={padX}
          y1={y}
          x2={w - 8}
          y2={y}
          stroke="var(--border)"
          stroke-dasharray="3 3"
        />
      ))}
      <text x={0} y={padY + 4} fill="var(--text-muted)" font-size="10" font-family="monospace">
        {maxV.toFixed(1)}
      </text>
      <text x={0} y={height - padY + 4} fill="var(--text-muted)" font-size="10" font-family="monospace">
        {minV.toFixed(1)}
      </text>
      <path d={linePath} fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" />
      {points.map((p, i) =>
        p.scaleKg !== null ? (
          <circle key={p.date} cx={toX(i)} cy={toY(p.scaleKg)} r="2.5" fill="var(--text-secondary)" opacity="0.7" />
        ) : null
      )}
    </svg>
  );
}
