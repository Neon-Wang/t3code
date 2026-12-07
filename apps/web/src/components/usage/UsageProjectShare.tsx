import {
  formatDayShort,
  formatPercent,
  formatTokens,
  formatUsd,
} from "@t3tools/shared/usageFormat";
import type { MergedUsage } from "@t3tools/shared/usageMerge";
import { T, useGT, useLocale } from "gt-react";
import { useId, useState } from "react";

import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { UsageBreakdownTable, type UsageBreakdownMetric } from "./UsageCostGroups";
import { PROVIDER_PRESENTATION } from "./usageProviders";

const PROJECT_COLORS = [
  PROVIDER_PRESENTATION.claude.color,
  PROVIDER_PRESENTATION.opencode.color,
  PROVIDER_PRESENTATION.pi.color,
  PROVIDER_PRESENTATION.antigravity.color,
  PROVIDER_PRESENTATION.muse.color,
  "var(--color-amber-500)",
  "var(--color-pink-500)",
  "var(--color-lime-600)",
];
const OUTSIDE_COLOR = "var(--muted-foreground)";
const OTHER_COLOR = "color-mix(in oklab, var(--muted-foreground) 52%, var(--background))";
const WIDTH = 960;
const HEIGHT = 100;
const TICKS = [100, 75, 50, 25, 0];

type ProjectDays = NonNullable<MergedUsage["projectDays"]>;
interface Totals {
  costUsd: number;
  tokens: number;
  hasPrice: boolean;
}
interface Series {
  key: string;
  label: string;
  color: string;
  totals: Totals;
  byDay: Map<string, Totals>;
}

const emptyTotals = (): Totals => ({ costUsd: 0, tokens: 0, hasPrice: false });
const valueOf = (totals: Totals, metric: UsageBreakdownMetric) =>
  metric === "cost" ? totals.costUsd : totals.tokens;

function addTotals(target: Totals, contribution: Totals) {
  target.costUsd += contribution.costUsd;
  target.tokens += contribution.tokens;
  target.hasPrice ||= contribution.hasPrice;
}

function addDay(series: Series, day: string, contribution: Totals) {
  addTotals(series.totals, contribution);
  const daily = series.byDay.get(day);
  if (daily) addTotals(daily, contribution);
  else series.byDay.set(day, { ...contribution });
}

function buildProjectShare(
  rows: ProjectDays,
  days: readonly string[],
  metric: UsageBreakdownMetric,
) {
  const projects = new Map<string, Series>();
  for (const row of rows) {
    const key =
      row.projectId === null ? "outside" : JSON.stringify([row.environmentId, row.projectId]);
    let series = projects.get(key);
    if (!series) {
      series = {
        key,
        label: row.projectTitle,
        color: OUTSIDE_COLOR,
        totals: emptyTotals(),
        byDay: new Map(),
      };
      projects.set(key, series);
    }
    addDay(series, row.day, { costUsd: row.costUsd, tokens: row.tokens, hasPrice: row.hasPrice });
  }
  const ranked = [...projects.values()].sort(
    (a, b) => valueOf(b.totals, metric) - valueOf(a.totals, metric) || a.key.localeCompare(b.key),
  );
  const series: Series[] = [];
  const other: Series = {
    key: "other",
    label: "",
    color: OTHER_COLOR,
    totals: emptyTotals(),
    byDay: new Map(),
  };
  let projectIndex = 0;
  for (const project of ranked) {
    if (project.key === "outside") {
      series.push(project);
    } else if (projectIndex < PROJECT_COLORS.length) {
      project.color = PROJECT_COLORS[projectIndex++]!;
      series.push(project);
    } else {
      project.color = OTHER_COLOR;
      for (const [day, totals] of project.byDay) addDay(other, day, totals);
    }
  }
  if (other.byDay.size > 0) series.push(other);

  const columns = days.map((day) => {
    const bands = series.map((entry) => entry.byDay.get(day));
    const total = bands.reduce((sum, band) => sum + (band ? valueOf(band, metric) : 0), 0);
    let cumulative = 0;
    const edges = [
      HEIGHT,
      ...bands.map((band) => {
        cumulative += band ? valueOf(band, metric) : 0;
        return total > 0 ? HEIGHT * (1 - cumulative / total) : HEIGHT;
      }),
    ];
    return { day, bands, total, edges };
  });

  const stepX = WIDTH / days.length;
  const paths = series.map(({ key, color }, index) => {
    const areas: string[] = [];
    for (let start = 0; start < columns.length;) {
      if (columns[start]!.total === 0) {
        start += 1;
        continue;
      }
      let end = start + 1;
      while (end < columns.length && columns[end]!.total > 0) end += 1;
      const edge = (layer: number) => [
        `${start * stepX},${columns[start]!.edges[layer]}`,
        ...columns
          .slice(start, end)
          .map(({ edges }, offset) => `${(start + offset + 0.5) * stepX},${edges[layer]}`),
        `${end * stepX},${columns[end - 1]!.edges[layer]}`,
      ];
      areas.push(`M${edge(index + 1).join(" L")} L${edge(index).reverse().join(" L")} Z`);
      start = end;
    }
    return { key, color, d: areas.join(" ") };
  });
  return { ranked, series, columns, paths, stepX };
}

function ProjectSharePlot({
  chart,
  metric,
  labelId,
}: {
  readonly chart: ReturnType<typeof buildProjectShare>;
  readonly metric: UsageBreakdownMetric;
  readonly labelId: string;
}) {
  const gt = useGT();
  const locale = useLocale();
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const hovered = hoverIndex === null ? undefined : chart.columns[hoverIndex];
  const hoverX = hoverIndex === null ? 0 : (hoverIndex + 0.5) * chart.stepX;
  const formatDay = (day: string) => formatDayShort(day, locale);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex gap-2">
        <div aria-hidden className="relative w-10 shrink-0">
          {TICKS.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 -translate-y-1/2 text-3xs text-muted-foreground tabular-nums"
              style={{ top: `${100 - tick}%` }}
            >
              {formatPercent(tick / 100, 0)}
            </span>
          ))}
        </div>
        <div
          className="relative h-56 min-w-0 flex-1"
          onMouseMove={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            const index = Math.floor(
              ((event.clientX - bounds.left) / bounds.width) * chart.columns.length,
            );
            setHoverIndex(Math.max(0, Math.min(chart.columns.length - 1, index)));
          }}
          onMouseLeave={() => setHoverIndex(null)}
        >
          <svg
            role="img"
            aria-labelledby={labelId}
            className="h-full w-full overflow-visible"
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            preserveAspectRatio="none"
          >
            {chart.paths.map(({ key, color, d }) => (
              <path key={key} d={d} fill={color} fillOpacity={0.8} />
            ))}
            {TICKS.map((tick) => (
              <line
                key={tick}
                x2={WIDTH}
                y1={HEIGHT - tick}
                y2={HEIGHT - tick}
                stroke="currentColor"
                className="text-border"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {hovered && (
              <line
                x1={hoverX}
                x2={hoverX}
                y2={HEIGHT}
                stroke="currentColor"
                className="text-foreground"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>

          {hovered && (
            <div
              className="surface-glass pointer-events-none absolute top-2 z-10 w-max max-w-[calc(100%-1rem)] rounded-xl border border-border/50 px-2.5 py-2 text-xs shadow-lg"
              style={hoverX < WIDTH / 2 ? { right: 8 } : { left: 8 }}
            >
              <div className="mb-1 text-muted-foreground">{formatDay(hovered.day)}</div>
              {hovered.bands.every((band) => band === undefined) ? (
                <T>No activity on this day.</T>
              ) : (
                chart.series.map((entry, index) => {
                  const band = hovered.bands[index];
                  if (!band) return null;
                  const label =
                    entry.key === "outside"
                      ? gt`Outside T3`
                      : entry.key === "other"
                        ? gt`Other`
                        : entry.label;
                  return (
                    <div key={entry.key} className="flex items-center gap-2 tabular-nums">
                      <span
                        aria-hidden
                        className="size-2 shrink-0 rounded-xs"
                        style={{ backgroundColor: entry.color }}
                      />
                      <span className="min-w-0 flex-1 truncate">{label}</span>
                      {metric === "tokens" && <span>{formatTokens(band.tokens)}</span>}
                      <span>{band.hasPrice ? formatUsd(band.costUsd, locale) : gt`Unpriced`}</span>
                      {hovered.total > 0 && (
                        <span className="w-14 text-right text-muted-foreground">
                          {formatPercent(valueOf(band, metric) / hovered.total)}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
      <div
        aria-hidden
        className="flex justify-between pl-12 text-3xs text-muted-foreground uppercase"
      >
        {chart.columns
          .filter(
            (_, index) =>
              index === 0 ||
              index === Math.floor(chart.columns.length / 2) ||
              index === chart.columns.length - 1,
          )
          .map(({ day }) => (
            <span key={day}>{formatDay(day)}</span>
          ))}
      </div>
    </div>
  );
}

export function UsageProjectShare({
  rows,
  days,
}: {
  readonly rows: ProjectDays;
  readonly days: readonly string[];
}) {
  const gt = useGT();
  const [metric, setMetric] = useState<UsageBreakdownMetric>("cost");
  const labelId = useId();
  const chart = buildProjectShare(rows, days, metric);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={labelId} className="text-sm font-medium text-foreground">
          <T>Daily project share</T>
        </h3>
        <ToggleGroup
          aria-labelledby={labelId}
          value={[metric]}
          onValueChange={([value]) => {
            if (value === "cost" || value === "tokens") setMetric(value);
          }}
        >
          <Toggle value="cost">
            <T>Cost</T>
          </Toggle>
          <Toggle value="tokens">
            <T>Tokens</T>
          </Toggle>
        </ToggleGroup>
      </div>
      {days.length > 1 && chart.series.length > 0 && (
        <ProjectSharePlot chart={chart} labelId={labelId} metric={metric} />
      )}
      <div className="min-w-0 overflow-x-auto">
        <UsageBreakdownTable
          rows={chart.ranked.map((row) => ({
            key: row.key,
            label: row.label,
            color: row.color,
            ...row.totals,
          }))}
          metric={metric}
          nameLabel={gt`Project`}
          fallbackLabel={gt`Outside T3`}
          shareOfTotal
        />
      </div>
    </div>
  );
}
