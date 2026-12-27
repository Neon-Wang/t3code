import type { UsageProviderKind } from "@t3tools/contracts/usage";
import { formatPercent, formatTokens, formatUsd } from "@t3tools/shared/usageFormat";
import { rankedCostGroups, type UsageCostGroup } from "@t3tools/shared/usageMerge";
import { Link } from "@tanstack/react-router";
import { T, useGT, useLocale } from "gt-react";
import { ChevronRightIcon } from "lucide-react";
import { Fragment, useState, type ReactNode } from "react";

import { cn } from "../../lib/utils";
import { InlineButton } from "../ui/button";
import { ProviderMark } from "./UsageProviderMark";
import { PROVIDER_PRESENTATION } from "./usageProviders";

const PAGE_SIZE = 30;
const NEUTRAL_BAR = "color-mix(in oklab, var(--foreground) 55%, var(--background))";

export type UsageBreakdownMetric = "cost" | "tokens";

/** One flat breakdown row, such as a provider instance or a tag. */
export interface UsageBreakdownRow {
  readonly key: string;
  readonly label: string;
  readonly color?: string | undefined;
  readonly provider?: UsageProviderKind | null | undefined;
  readonly costUsd: number;
  readonly tokens: number;
  readonly hasPrice?: boolean;
}

function valueOf(row: { costUsd: number; tokens: number }, metric: UsageBreakdownMetric) {
  return metric === "tokens" ? row.tokens : row.costUsd;
}

function BreakdownHead({ nameLabel }: { readonly nameLabel: ReactNode }) {
  return (
    <thead>
      <tr className="border-b border-border text-right text-xs text-muted-foreground">
        <th className="py-2 pr-3 pl-2 text-left font-normal">#</th>
        <th className="w-full py-2 text-left font-normal">{nameLabel}</th>
        <th className="py-2 pl-6 font-normal">
          <T>Cost</T>
        </th>
        <th className="hidden py-2 pl-6 font-normal sm:table-cell">
          <T context="column heading, percentage share">Share</T>
        </th>
        <th className="py-2 pr-2 pl-6 font-normal">
          <T>Tokens</T>
        </th>
      </tr>
    </thead>
  );
}

function EmptyRow() {
  return (
    <tr>
      <td colSpan={5} className="py-6 text-center text-muted-foreground">
        <T>No activity in this window.</T>
      </td>
    </tr>
  );
}

function ShareBar({
  value,
  peak,
  color,
  className,
}: {
  value: number;
  peak: number;
  color: string;
  className?: string;
}) {
  if (value <= 0 || peak <= 0) return null;
  return (
    <div aria-hidden className={cn("mt-1.5 h-0.5 max-w-48", className)}>
      <div
        className="h-full rounded-full"
        style={{ width: `max(2px, ${(value / peak) * 100}%)`, backgroundColor: color }}
      />
    </div>
  );
}

function RowMark({ row }: { readonly row: UsageBreakdownRow }) {
  if (row.provider) return <ProviderMark provider={row.provider} className="size-3.5 shrink-0" />;
  return (
    <span
      aria-hidden
      className="size-2 shrink-0 rounded-full bg-muted-foreground/40"
      style={row.color ? { backgroundColor: row.color } : undefined}
    />
  );
}

/** Ranked table for flat groups, laid out like the model breakdown. */
export function UsageBreakdownTable({
  rows,
  nameLabel,
  metric,
  fallbackLabel,
  shareOfTotal = false,
}: {
  readonly rows: readonly UsageBreakdownRow[];
  readonly nameLabel: ReactNode;
  readonly metric: UsageBreakdownMetric;
  readonly fallbackLabel: string;
  readonly shareOfTotal?: boolean;
}) {
  const gt = useGT();
  const locale = useLocale();
  const ranked = rows.toSorted(
    (a, b) => valueOf(b, metric) - valueOf(a, metric) || a.label.localeCompare(b.label),
  );
  const total = ranked.reduce((sum, row) => sum + valueOf(row, metric), 0);
  const peak = shareOfTotal
    ? total
    : ranked.reduce((max, row) => Math.max(max, valueOf(row, metric)), 0);
  return (
    <table className="w-full text-sm">
      <BreakdownHead nameLabel={nameLabel} />
      <tbody>
        {ranked.length === 0 ? (
          <EmptyRow />
        ) : (
          ranked.map((row, index) => {
            const value = valueOf(row, metric);
            const color =
              row.color ?? (row.provider ? PROVIDER_PRESENTATION[row.provider].color : NEUTRAL_BAR);
            return (
              <tr
                key={row.key}
                className="border-b border-border/50 text-right whitespace-nowrap text-muted-foreground tabular-nums transition-colors hover:bg-muted/50"
              >
                <td className="py-2.5 pr-3 pl-2 text-left text-xs">{index + 1}</td>
                <td className="py-2.5 text-left whitespace-normal">
                  <div className="flex min-w-0 items-center gap-2 text-foreground">
                    <RowMark row={row} />
                    <span className="min-w-0 truncate">{row.label || fallbackLabel}</span>
                  </div>
                  <ShareBar value={value} peak={peak} color={color} />
                </td>
                <td className="py-2.5 pl-6 text-foreground">
                  {row.hasPrice === false ? gt`Unpriced` : formatUsd(row.costUsd, locale)}
                </td>
                <td className="hidden py-2.5 pl-6 sm:table-cell">
                  {total > 0 ? formatPercent(value / total) : ""}
                </td>
                <td className="py-2.5 pr-2 pl-6">{formatTokens(row.tokens)}</td>
              </tr>
            );
          })
        )}
      </tbody>
    </table>
  );
}

function useCostGroupLabel() {
  const gt = useGT();
  return (row: UsageCostGroup) => {
    switch (row.kind) {
      case "outside":
        return gt`Outside T3`;
      case "unsupported":
        return gt`Unmatched ${{ provider: PROVIDER_PRESENTATION[row.label as UsageProviderKind]?.label ?? row.label }} usage`;
      case "deleted":
        return gt`Deleted thread`;
      default:
        // Subagent rows carry the provider's agent id, which is long and opaque.
        return !row.threadId && /^[0-9a-f-]{16,}$/i.test(row.label)
          ? gt`Subagent ${{ id: row.label.slice(0, 8) }}`
          : row.label;
    }
  };
}

/**
 * A group's own children, without the "main agent" leaf: that leaf is the group itself, so
 * listing it beside the subagents would show the same spend twice.
 */
function subgroups(row: UsageCostGroup) {
  return rankedCostGroups(row.children).filter((child) => child.kind !== "main");
}

/** "Self $X · Subagents $Y" for a group that delegated work; null when it delegated nothing. */
function useSplitLabel() {
  const gt = useGT();
  const locale = useLocale();
  return (row: UsageCostGroup, children: readonly UsageCostGroup[]) => {
    if (children.length === 0) return null;
    const delegated = children.reduce((sum, child) => sum + child.costUsd, 0);
    return gt`Self ${{ self: formatUsd(Math.max(0, row.costUsd - delegated), locale) }} · Subagents ${{ subagents: formatUsd(delegated, locale) }}`;
  };
}

function CostGroupName({
  row,
  label,
  className,
}: {
  readonly row: UsageCostGroup;
  readonly label: string;
  readonly className?: string;
}) {
  return row.threadId ? (
    <Link
      className={cn("min-w-0 truncate hover:underline", className)}
      to="/$environmentId/$threadId"
      params={{ environmentId: row.environmentId, threadId: row.threadId }}
    >
      {label}
    </Link>
  ) : (
    <span className={cn("min-w-0 truncate", className)}>{label}</span>
  );
}

function ExpandToggle({
  label,
  expanded,
  onToggle,
  className,
}: {
  readonly label: string;
  readonly expanded: boolean;
  readonly onToggle: () => void;
  readonly className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={expanded}
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:text-foreground",
        className,
      )}
      onClick={onToggle}
    >
      <ChevronRightIcon
        aria-hidden
        className={cn("size-3.5 transition-transform", expanded && "rotate-90")}
      />
    </button>
  );
}

/** Project or thread totals as an expandable tree; `panel` is the compact thread-details list. */
export function UsageCostGroups({
  groups,
  variant = "default",
  metric = "cost",
  nameLabel,
}: {
  readonly groups: ReadonlyMap<string, UsageCostGroup>;
  readonly variant?: "default" | "panel";
  readonly metric?: UsageBreakdownMetric;
  readonly nameLabel?: ReactNode;
}) {
  const ranked = rankedCostGroups(groups).filter((row) => row.kind !== "main");
  if (variant === "panel") return <PanelGroups ranked={ranked} depth={0} />;
  return (
    <table className="w-full text-sm">
      <BreakdownHead nameLabel={nameLabel} />
      <tbody>
        {ranked.length === 0 ? (
          <EmptyRow />
        ) : (
          <TreeRows ranked={ranked} depth={0} metric={metric} />
        )}
      </tbody>
    </table>
  );
}

function TreeRows({
  ranked,
  depth,
  metric,
  parentValue,
}: {
  readonly ranked: readonly UsageCostGroup[];
  readonly depth: number;
  readonly metric: UsageBreakdownMetric;
  /** Nested shares read as a part of the parent row, not of their siblings. */
  readonly parentValue?: number;
}) {
  const gt = useGT();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const total = parentValue ?? ranked.reduce((sum, row) => sum + valueOf(row, metric), 0);
  const peak = ranked.reduce((max, row) => Math.max(max, valueOf(row, metric)), 0);
  return (
    <>
      {ranked.slice(0, limit).map((row, index) => (
        <TreeRow
          key={row.key}
          row={row}
          rank={depth === 0 ? index + 1 : null}
          depth={depth}
          metric={metric}
          total={total}
          peak={peak}
        />
      ))}
      {ranked.length > limit ? (
        <tr className="border-b border-border/50">
          <td />
          <td colSpan={4} className="py-2" style={{ paddingInlineStart: `${depth * 1.25}rem` }}>
            <InlineButton onClick={() => setLimit(limit + PAGE_SIZE)}>
              {gt`Show ${{ count: Math.min(PAGE_SIZE, ranked.length - limit) }} more`}
            </InlineButton>
          </td>
        </tr>
      ) : null}
    </>
  );
}

function TreeRow({
  row,
  rank,
  depth,
  metric,
  total,
  peak,
}: {
  readonly row: UsageCostGroup;
  readonly rank: number | null;
  readonly depth: number;
  readonly metric: UsageBreakdownMetric;
  readonly total: number;
  readonly peak: number;
}) {
  const gt = useGT();
  const locale = useLocale();
  const labelFor = useCostGroupLabel();
  const splitLabel = useSplitLabel();
  const [expanded, setExpanded] = useState(false);
  const label = labelFor(row);
  const value = valueOf(row, metric);
  const nested = depth > 0;
  const children = subgroups(row);
  const split = splitLabel(row, children);
  return (
    <Fragment>
      <tr
        className={cn(
          "border-b border-border/50 text-right whitespace-nowrap text-muted-foreground tabular-nums transition-colors hover:bg-muted/50",
          nested && "bg-muted/20",
        )}
      >
        <td className="py-2.5 pr-3 pl-2 text-left text-xs">{rank ?? ""}</td>
        <td className="py-2.5 text-left whitespace-normal">
          <div
            className={cn(
              "flex min-w-0 items-center gap-1.5",
              nested ? "text-foreground/80" : "text-foreground",
            )}
            style={{ paddingInlineStart: `${depth * 1.25}rem` }}
          >
            {children.length > 0 ? (
              <ExpandToggle
                label={label}
                expanded={expanded}
                onToggle={() => setExpanded(!expanded)}
                className="-ms-1 size-5"
              />
            ) : (
              <span aria-hidden className="w-4 shrink-0" />
            )}
            <CostGroupName row={row} label={label} />
          </div>
          <div
            className="flex items-center gap-3"
            style={{ paddingInlineStart: `${depth * 1.25 + 1.375}rem` }}
          >
            <div className="w-48 shrink-0">
              <ShareBar value={value} peak={peak} color={NEUTRAL_BAR} />
            </div>
            {split ? (
              <span className="mt-1.5 truncate text-xs text-muted-foreground">{split}</span>
            ) : null}
          </div>
        </td>
        <td className={cn("py-2.5 pl-6", nested ? "text-foreground/80" : "text-foreground")}>
          {row.hasPrice ? formatUsd(row.costUsd, locale) : gt`Unpriced`}
        </td>
        <td className="hidden py-2.5 pl-6 sm:table-cell">
          {total > 0 ? formatPercent(value / total) : ""}
        </td>
        <td className="py-2.5 pr-2 pl-6">{formatTokens(row.tokens)}</td>
      </tr>
      {expanded ? (
        <TreeRows ranked={children} depth={depth + 1} metric={metric} parentValue={value} />
      ) : null}
    </Fragment>
  );
}

function PanelGroups({
  ranked,
  depth,
}: {
  readonly ranked: readonly UsageCostGroup[];
  readonly depth: number;
}) {
  const gt = useGT();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const peak = ranked.reduce((max, row) => Math.max(max, row.costUsd), 0);
  return (
    <ul className="flex min-w-0 flex-col gap-px">
      {ranked.slice(0, limit).map((row) => (
        <PanelRow key={row.key} row={row} depth={depth} peak={peak} />
      ))}
      {ranked.length > limit ? (
        <li className="px-2 py-1" style={{ paddingInlineStart: `${depth * 0.875 + 1.75}rem` }}>
          <InlineButton onClick={() => setLimit(limit + PAGE_SIZE)}>
            {gt`Show ${{ count: Math.min(PAGE_SIZE, ranked.length - limit) }} more`}
          </InlineButton>
        </li>
      ) : null}
    </ul>
  );
}

function PanelRow({
  row,
  depth,
  peak,
}: {
  readonly row: UsageCostGroup;
  readonly depth: number;
  readonly peak: number;
}) {
  const gt = useGT();
  const locale = useLocale();
  const labelFor = useCostGroupLabel();
  const splitLabel = useSplitLabel();
  const [expanded, setExpanded] = useState(false);
  const label = labelFor(row);
  const children = subgroups(row);
  const split = splitLabel(row, children);
  return (
    <li>
      <div
        className="rounded-md px-2 py-1.5 hover:bg-muted/60"
        style={{ paddingInlineStart: `${depth * 0.875 + 0.5}rem` }}
      >
        <div className="flex min-w-0 items-center gap-1.5 text-sm">
          {children.length > 0 ? (
            <ExpandToggle
              label={label}
              expanded={expanded}
              onToggle={() => setExpanded(!expanded)}
              className="size-4"
            />
          ) : (
            <span aria-hidden className="w-4 shrink-0" />
          )}
          <CostGroupName row={row} label={label} className="flex-1 text-foreground/90" />
          <span className="shrink-0 tabular-nums text-foreground">
            {row.hasPrice ? formatUsd(row.costUsd, locale) : gt`Unpriced`}
          </span>
        </div>
        <div className="flex items-center gap-2 ps-5.5">
          <div className="min-w-0 flex-1">
            {split ? (
              <span className="mt-1 block truncate text-2xs text-muted-foreground">{split}</span>
            ) : (
              <ShareBar
                value={row.costUsd}
                peak={peak}
                color={NEUTRAL_BAR}
                className="mt-1 max-w-none opacity-45"
              />
            )}
          </div>
          <span className="mt-1 shrink-0 text-2xs tabular-nums text-muted-foreground">
            {gt`${{ count: formatTokens(row.tokens) }} tokens`}
          </span>
        </div>
      </div>
      {expanded ? <PanelGroups ranked={children} depth={depth + 1} /> : null}
    </li>
  );
}
