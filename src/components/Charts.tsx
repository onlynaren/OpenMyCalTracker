import { useState } from 'preact/hooks';
import type { TrendPoint } from '../engine/analytics';

export function CalorieArcGauge({
  eaten,
  target
}: {
  eaten: number;
  target: number;
}) {
  const w = 240;
  const h = 148;
  const cx = w / 2;
  const cy = 122;
  const r = 92;
  const stroke = 16;
  const pct = target > 0 ? Math.min(1, Math.max(0, eaten / target)) : 0;
  const remaining = target - eaten;

  const arcPath = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  const halfCirc = Math.PI * r;
  const dashOffset = halfCirc * (1 - pct);

  // Angle from PI (left) to 0 (right)
  const angle = Math.PI * (1 - pct);
  const thumbX = cx + r * Math.cos(angle);
  const thumbY = cy - r * Math.sin(angle);

  return (
    <div class="relative flex flex-col items-center">
      <svg viewBox={`0 0 ${w} ${h}`} class="w-full max-w-[240px] overflow-visible">
        <path
          d={arcPath}
          fill="none"
          stroke="var(--surface-raised)"
          stroke-width={stroke}
          stroke-linecap="round"
        />
        <path
          d={arcPath}
          fill="none"
          stroke="var(--accent)"
          stroke-width={stroke}
          stroke-linecap="round"
          stroke-dasharray={halfCirc}
          stroke-dashoffset={dashOffset}
        />
        <circle
          cx={thumbX}
          cy={thumbY}
          r={8}
          fill="var(--surface)"
          stroke="var(--accent)"
          stroke-width={3.5}
        />
      </svg>
      <div class="absolute inset-x-0 bottom-3 flex flex-col items-center text-center pointer-events-none">
        <div class="text-4xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)] leading-none">
          {Math.abs(remaining)}
        </div>
        <div class="text-xs text-[var(--text-secondary)] mt-1">
          {remaining >= 0 ? 'kcal remaining' : 'kcal over target'}
        </div>
        <div class="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
          {eaten} / {target} kcal eaten
        </div>
      </div>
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
                class={`w-[12px] sm:w-[16px] rounded-full transition-[height,background-color] duration-300 ${
                  d.kcal === 0
                    ? 'bg-[var(--border-strong)]'
                    : d.isToday
                      ? 'bg-[var(--accent)]'
                      : 'bg-[var(--text-muted)] group-hover:bg-[var(--text-secondary)]'
                }`}
                style={{ height: `${d.kcal === 0 ? 5 : h}%` }}
              />
            </button>
          );
        })}
      </div>
      <div class="flex justify-between gap-0.5 sm:gap-1 pl-[36px] mt-2">
        {days.map((d) => (
          <span
            key={d.label}
            class={`flex-1 min-w-0 text-center text-[11px] ${
              d.isToday ? 'text-[var(--text-primary)] font-medium' : 'text-[var(--text-muted)]'
            }`}
          >
            <span class="md:hidden">{d.label.slice(0, 1)}</span>
            <span class="hidden md:inline">{d.label}</span>
          </span>
        ))}
      </div>
      {activeIdx !== null && days[activeIdx] && (
        <div class="mt-1.5 text-[11px] text-[var(--text-secondary)] tabular-nums text-center">
          {days[activeIdx].label} · {days[activeIdx].kcal} / {target} kcal
        </div>
      )}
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

export function WeightSparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const w = 120;
  const h = 28;
  const min = Math.min(...values) - 0.3;
  const max = Math.max(...values) + 0.3;
  const span = Math.max(0.5, max - min);
  const path = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 4 - ((v - min) / span) * (h - 8);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
  const lastX = w;
  const lastY = h - 4 - ((values[values.length - 1] - min) / span) * (h - 8);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} class="w-full h-7 mt-2 overflow-visible" aria-hidden="true">
      <path d={path} fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" />
      <circle cx={lastX} cy={lastY} r="3" fill="var(--accent)" />
    </svg>
  );
}
