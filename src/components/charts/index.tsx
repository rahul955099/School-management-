/**
 * Themed Recharts wrappers.
 * Rules (see dataviz guidance): categorical colours in fixed order (--chart-1…5, validated for
 * CVD in light and dark); one y-axis only; 2px lines; 4px rounded bar ends; recessive grid;
 * a legend whenever there are 2+ series; a hover tooltip on every chart; text uses text tokens.
 */
import * as React from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, PolarAngleAxis,
  RadialBar, RadialBarChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { cn } from "@/lib/utils";

export const SERIES_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

export interface Series {
  key: string;
  label: string;
  color?: string;
}

const axisProps = {
  tickLine: false,
  axisLine: false,
  tick: { fill: "var(--muted-foreground)", fontSize: 12 },
} as const;

type Formatter = (v: number) => string;

function TooltipBox({
  active,
  payload,
  label,
  formatter,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number; color?: string; dataKey?: string; payload?: Record<string, unknown> }[];
  label?: string | number;
  formatter?: Formatter;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-36 rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg">
      {label !== undefined && label !== "" && <div className="mb-1.5 font-semibold text-foreground">{label}</div>}
      <div className="space-y-1">
        {payload.map((p, i) => (
          <div key={i} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="size-2 rounded-full" style={{ background: p.color ?? (p.payload?.fill as string) }} aria-hidden />
              {p.name}
            </span>
            <span className="font-semibold tabular-nums text-foreground">
              {typeof p.value === "number" ? (formatter ? formatter(p.value) : p.value.toLocaleString("en-IN")) : p.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function LegendRow({ series }: { series: Series[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {series.map((s, i) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: s.color ?? SERIES_COLORS[i] }} aria-hidden />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

function Frame({ height, children, label, className }: { height: number; children: React.ReactElement; label: string; className?: string }) {
  return (
    <div role="img" aria-label={label} className={cn("w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

interface CartesianProps<T> {
  data: T[];
  xKey: string;
  series: Series[];
  height?: number;
  formatter?: Formatter;
  yDomain?: [number | "auto", number | "auto"];
  label: string;
  className?: string;
}

export function AreaTrend<T extends object>({ data, xKey, series, height = 260, formatter, yDomain, label, className }: CartesianProps<T>) {
  const id = React.useId().replace(/:/g, "");
  return (
    <div className={className}>
      <Frame height={height} label={label}>
        <AreaChart data={data as Record<string, unknown>[]} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <defs>
            {series.map((s, i) => (
              <linearGradient key={s.key} id={`${id}-${i}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color ?? SERIES_COLORS[i]} stopOpacity={0.22} />
                <stop offset="100%" stopColor={s.color ?? SERIES_COLORS[i]} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis dataKey={xKey} {...axisProps} dy={6} />
          <YAxis {...axisProps} width={62} domain={yDomain} tickFormatter={formatter} />
          <Tooltip content={<TooltipBox formatter={formatter} />} cursor={{ stroke: "var(--border)", strokeWidth: 1 }} />
          {series.map((s, i) => (
            <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color ?? SERIES_COLORS[i]} strokeWidth={2} fill={`url(#${id}-${i})`} activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--card)" }} />
          ))}
        </AreaChart>
      </Frame>
      <LegendRow series={series} />
    </div>
  );
}

export function LineTrend<T extends object>({ data, xKey, series, height = 260, formatter, yDomain, label, className, dashedKeys = [] }: CartesianProps<T> & { dashedKeys?: string[] }) {
  return (
    <div className={className}>
      <Frame height={height} label={label}>
        <LineChart data={data as Record<string, unknown>[]} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis dataKey={xKey} {...axisProps} dy={6} />
          <YAxis {...axisProps} width={62} domain={yDomain} tickFormatter={formatter} />
          <Tooltip content={<TooltipBox formatter={formatter} />} cursor={{ stroke: "var(--border)" }} />
          {series.map((s, i) => (
            <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color ?? SERIES_COLORS[i]} strokeWidth={2} strokeDasharray={dashedKeys.includes(s.key) ? "5 4" : undefined} dot={{ r: 4, strokeWidth: 2, fill: "var(--card)" }} activeDot={{ r: 6, strokeWidth: 2, stroke: "var(--card)" }} />
          ))}
        </LineChart>
      </Frame>
      <LegendRow series={series} />
    </div>
  );
}

export function BarCompare<T extends object>({
  data, xKey, series, height = 260, formatter, yDomain, label, className, layout = "horizontal", stacked = false, colorByIndex = false,
}: CartesianProps<T> & { layout?: "horizontal" | "vertical"; stacked?: boolean; colorByIndex?: boolean }) {
  const vertical = layout === "vertical";
  return (
    <div className={className}>
      <Frame height={height} label={label}>
        <BarChart data={data as Record<string, unknown>[]} layout={vertical ? "vertical" : "horizontal"} margin={{ top: 8, right: 12, left: vertical ? 8 : -8, bottom: 0 }} barGap={2} barCategoryGap="28%">
          <CartesianGrid vertical={vertical} horizontal={!vertical} stroke="var(--chart-grid)" />
          {vertical ? (
            <>
              <XAxis type="number" {...axisProps} domain={yDomain} tickFormatter={formatter} />
              <YAxis type="category" dataKey={xKey} {...axisProps} width={92} />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} {...axisProps} dy={6} interval={0} />
              <YAxis {...axisProps} width={62} domain={yDomain} tickFormatter={formatter} />
            </>
          )}
          <Tooltip content={<TooltipBox formatter={formatter} />} cursor={{ fill: "var(--muted)", opacity: 0.6 }} />
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              fill={s.color ?? SERIES_COLORS[i]}
              stackId={stacked ? "a" : undefined}
              radius={stacked ? (i === series.length - 1 ? (vertical ? [0, 4, 4, 0] : [4, 4, 0, 0]) : 0) : vertical ? [0, 4, 4, 0] : [4, 4, 0, 0]}
              maxBarSize={36}
              stroke={stacked ? "var(--card)" : undefined}
              strokeWidth={stacked ? 2 : 0}
            >
              {colorByIndex && data.map((_, k) => <Cell key={k} fill={SERIES_COLORS[k % SERIES_COLORS.length]} />)}
            </Bar>
          ))}
        </BarChart>
      </Frame>
      {!colorByIndex && <LegendRow series={series} />}
    </div>
  );
}

export function Donut({
  data, height = 220, formatter, label, centerLabel, centerValue, className, showLegend = true,
}: {
  data: { name: string; value: number; color?: string }[];
  height?: number;
  formatter?: Formatter;
  label: string;
  centerLabel?: string;
  centerValue?: string;
  className?: string;
  showLegend?: boolean;
}) {
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <div className={cn("@container w-full min-w-0", className)}>
    <div className="flex w-full min-w-0 flex-col items-center gap-3 @md:flex-row @md:gap-6">
      <div className="relative w-full max-w-[220px] shrink-0" style={{ height }}>
        <Frame height={height} label={label}>
          <PieChart>
            <Tooltip content={<TooltipBox formatter={formatter} />} />
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="64%" outerRadius="92%" paddingAngle={1.5} stroke="var(--card)" strokeWidth={2} cornerRadius={4}>
              {data.map((d, i) => (
                <Cell key={d.name} fill={d.color ?? SERIES_COLORS[i % SERIES_COLORS.length]} />
              ))}
            </Pie>
          </PieChart>
        </Frame>
        {(centerValue || centerLabel) && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-display text-xl font-bold tabular-nums">{centerValue}</span>
            <span className="text-xs text-muted-foreground">{centerLabel}</span>
          </div>
        )}
      </div>
      {showLegend && (
        <ul className="w-full min-w-0 space-y-2 text-sm">
          {data.map((d, i) => (
            <li key={d.name} className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                <span className="size-2.5 shrink-0 rounded-sm" style={{ background: d.color ?? SERIES_COLORS[i % SERIES_COLORS.length] }} aria-hidden />
                <span className="truncate">{d.name}</span>
              </span>
              <span className="shrink-0 font-medium tabular-nums">
                {formatter ? formatter(d.value) : d.value.toLocaleString("en-IN")}
                <span className="ml-1.5 text-xs text-muted-foreground">{total ? Math.round((d.value / total) * 100) : 0}%</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
    </div>
  );
}

/** Single-value radial gauge (e.g. attendance %). */
export function RadialGauge({ value, label, size = 150, color = "var(--chart-1)", sublabel }: { value: number; label: string; size?: number; color?: string; sublabel?: string }) {
  return (
    <div className="relative" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${value}%`}>
      <ResponsiveContainer width="100%" height="100%">
        <RadialBarChart innerRadius="78%" outerRadius="100%" data={[{ value }]} startAngle={90} endAngle={-270}>
          <PolarAngleAxis type="number" domain={[0, 100]} tick={false} angleAxisId={0} />
          <RadialBar background={{ fill: "var(--muted)" }} dataKey="value" cornerRadius={20} fill={color} angleAxisId={0} />
        </RadialBarChart>
      </ResponsiveContainer>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-2xl font-bold tabular-nums">{value}%</span>
        {sublabel && <span className="text-xs text-muted-foreground">{sublabel}</span>}
      </div>
    </div>
  );
}

/** Tiny trend line for stat tiles. Decorative: the tile's number carries the value. */
export function Sparkline({ data, color = "var(--chart-1)", height = 36 }: { data: number[]; color?: string; height?: number }) {
  const points = data.map((v, i) => ({ i, v }));
  return (
    <div style={{ height }} className="w-full" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 4, bottom: 4, left: 0, right: 0 }}>
          <Line type="monotone" dataKey="v" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

