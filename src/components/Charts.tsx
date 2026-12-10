import { useState } from 'preact/hooks';
import type { TrendPoint } from '../engine/analytics';

export function CalorieRing({
  eaten,
  target,
  size = 84
}: {
  eaten: number;
  target: number;
  size?: number;
}) {
  const stroke = 7;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = target > 0 ? Math.min(1, Math.max(0, eaten / target)) : 0;
  const offset = circ * (1 - pct);
  const over = target > 0 && eaten > target * 1.05;

  return (
    <div class="relative shrink-0 flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} class="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--border-strong)"
          stroke-width={stroke}
        />
        {eaten === 0 && (
          <circle cx={size - stroke / 2} cy={size / 2} r={stroke / 2} fill="var(--accent)" />
        )}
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
          class="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      <span class="absolute text-xs font-semibold tabular-nums text-[var(--text-primary)]">
        {Math.round(pct * 100)}%
      </span>
    </div>
  );
}

export function WeekBarChart({
  days,
  target
}: {
  days: Array<{ label: string; kcal: number; isToday?: boolean }>;
  target: number;
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const maxVal = Math.max(target * 1.15, ...days.map((d) => d.kcal), 100);
  const targetPct = Math.min(92, (target / maxVal) * 100);

  const summary = `${days.map((d) => `${d.label} ${d.kcal} kcal`).join(', ')}. Target ${target} kcal.`;

  return (
    <div class="w-full pt-3" role="group" aria-label={`Weekly calorie chart. ${summary}`}>
      <div class="relative h-28 pl-[40px] flex items-end justify-between gap-1 sm:gap-2">
        {/* Target reference line */}
        <div
          class="absolute left-0 right-0 border-t border-dashed border-[var(--text-muted)]/50 pointer-events-none"
          style={{ bottom: `${targetPct}%` }}
        >
          <span class="absolute left-0 -top-2.5 pr-1.5 bg-[var(--surface)] text-[11px] font-mono text-[var(--text-secondary)] tabular-nums leading-none">
            {target}
          </span>
        </div>

        {days.map((d, idx) => {
          const h = Math.max(5, Math.min(100, (d.kcal / maxVal) * 100));
          const isSelected = activeIdx === idx;
          return (
            <button
              key={d.label}
              type="button"
              onClick={() => setActiveIdx(isSelected ? null : idx)}
              onMouseEnter={() => setActiveIdx(idx)}
              onMouseLeave={() => setActiveIdx(null)}
              onFocus={() => setActiveIdx(idx)}
              onBlur={() => setActiveIdx(null)}
              class="flex-1 min-w-0 flex flex-col items-center h-full justify-end relative z-10 group rounded-md"
              aria-label={`${d.label}: ${d.kcal} kcal`}
            >
              {isSelected && d.kcal > 0 && (
                <span class="absolute -top-5 px-1.5 py-0.5 rounded bg-[var(--surface-raised)] border border-[var(--border-strong)] text-[10px] font-medium tabular-nums text-[var(--text-primary)] whitespace-nowrap shadow-sm">
                  {d.kcal}
                </span>
              )}
              <div
                class={`w-[12px] sm:w-[16px] rounded-full transition-all duration-300 ${
                  d.kcal === 0
                    ? 'bg-[var(--border-strong)]'
                    : d.isToday
                      ? 'bg-[var(--accent)] shadow-[0_0_12px_rgba(217,139,58,0.3)]'
                      : 'bg-[var(--text-muted)] group-hover:bg-[var(--text-secondary)]'
                }`}
                style={{ height: `${d.kcal === 0 ? 5 : h}%` }}
              />
            </button>
          );
        })}
      </div>
      <div class="flex justify-between gap-1 sm:gap-2 pl-[40px] mt-2">
        {days.map((d) => (
          <span
            key={d.label}
            class={`flex-1 min-w-0 text-center text-[11px] truncate ${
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
  const bottomPad = 24;
  const vals = points.flatMap((p) => (p.scaleKg !== null ? [p.scaleKg, p.trendKg] : [p.trendKg]));
  const minV = Math.min(...vals) - 0.5;
  const maxV = Math.max(...vals) + 0.5;
  const span = Math.max(1, maxV - minV);

  const toX = (i: number) =>
    points.length === 1 ? (w + padX) / 2 : padX + (i / (points.length - 1)) * (w - padX - 8);
  const toY = (v: number) => height - bottomPad - ((v - minV) / span) * (height - padY - bottomPad);

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.trendKg).toFixed(1)}`)
    .join(' ');

  const startLabel = points[0].date.slice(5);
  const endLabel = points[points.length - 1].date.slice(5);

  return (
    <svg
      viewBox={`0 0 ${w} ${height}`}
      class="w-full"
      style={{ height: `${height}px` }}
      role="img"
      aria-label={`Weight trend from ${points[0].date} (${points[0].trendKg.toFixed(1)} kg) to ${points[points.length - 1].date} (${points[points.length - 1].trendKg.toFixed(1)} kg)`}
    >
      {[padY, (height - bottomPad + padY) / 2, height - bottomPad].map((y, idx) => (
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
      <text x={0} y={height - bottomPad + 4} fill="var(--text-muted)" font-size="10" font-family="monospace">
        {minV.toFixed(1)}
      </text>
      <path d={linePath} fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" />
      {points.map((p, i) =>
        p.scaleKg !== null ? (
          <circle key={p.date} cx={toX(i)} cy={toY(p.scaleKg)} r="2.5" fill="var(--text-secondary)" opacity="0.7" />
        ) : null
      )}
      <text x={padX} y={height - 4} fill="var(--text-muted)" font-size="10" font-family="monospace">
        {startLabel}
      </text>
      {points.length > 1 && (
        <text
          x={w - 8}
          y={height - 4}
          text-anchor="end"
          fill="var(--text-muted)"
          font-size="10"
          font-family="monospace"
        >
          {endLabel}
        </text>
      )}
    </svg>
  );
}
