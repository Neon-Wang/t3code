import { AuthDiagnosticsReadScope, type EnvironmentId, type ThreadId } from "@t3tools/contracts";
import { useAtomValue } from "@effect/atom-react";
import { formatTokens, formatUsd, makeWindow } from "@t3tools/shared/usageFormat";
import { groupThreadCosts } from "@t3tools/shared/usageMerge";
import { Link } from "@tanstack/react-router";
import { useGT, useLocale } from "gt-react";
import { ChevronRightIcon, CoinsIcon } from "lucide-react";

import { cn } from "../../lib/utils";
import { useThreadShell } from "../../state/entities";
import { useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { UsageCostGroups } from "../usage/UsageCostGroups";
import { ThreadDetailsControl } from "./ThreadDetailsControl";
import { ThreadDetailsSection } from "./ThreadDetailsSection";
import {
  THREAD_DETAILS_PANEL_CHEVRON_CLASS,
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LABEL_CLASS,
} from "./threadDetailsPanelStyles";

const DAY_MS = 86_400_000;

/** Days from the day before `createdAt` through today, so a time zone offset cannot drop its first day. */
export function threadUsageWindowDays(createdAt: string, nowMs = Date.now()): number {
  const createdMs = Date.parse(createdAt);
  if (Number.isNaN(createdMs)) return 1;
  return Math.max(1, Math.ceil((nowMs - createdMs) / DAY_MS) + 2);
}

export function ThreadDetailsCost({
  threadId,
  environmentId,
}: {
  threadId: ThreadId;
  environmentId: EnvironmentId;
}) {
  const gt = useGT();
  const locale = useLocale();
  const modelFilter = useAtomValue(serverEnvironment.usageModelFilterAtom(environmentId));
  const allowed = useEnvironmentScope(environmentId, AuthDiagnosticsReadScope);
  const createdAt = useThreadShell({ environmentId, threadId })?.createdAt;
  // A thread's usage starts when it is created; an unbounded window rescans every transcript.
  const windowDays = createdAt === undefined ? null : threadUsageWindowDays(createdAt);
  const usage = useEnvironmentQuery(
    allowed && windowDays !== null
      ? serverEnvironment.usageSummary({
          environmentId,
          input: {
            ...makeWindow(windowDays),
            threadBreakdown: { threadId },
            modelFilter,
          },
        })
      : null,
  );
  const rows = usage.data?.threadCosts;
  const root =
    rows &&
    [
      ...groupThreadCosts(
        rows.map((row) => ({ ...row, environmentId })),
        "threads",
        threadId,
      ).values(),
    ][0];
  const breakdownGroups = root?.children;
  const hasBreakdown = (breakdownGroups?.size ?? 0) > 0;
  const children = [...(breakdownGroups?.values() ?? [])].filter((child) => child.kind !== "main");
  const childCost = children.reduce((sum, child) => sum + child.costUsd, 0);
  const childTokens = children.reduce((sum, child) => sum + child.tokens, 0);
  if (!allowed) return null;

  const costLabel = root && !root.hasPrice ? gt("Unpriced") : formatUsd(root?.costUsd ?? 0, locale);
  const tokensLabel = gt("{count} tokens", { count: formatTokens(root?.tokens ?? 0) });
  const trailingLabel =
    usage.error ??
    (!usage.data ? gt("Loading…") : !rows ? gt("Server version too old") : costLabel);
  const ready = Boolean(usage.data && rows);
  const childCostLabel = children.some((child) => child.hasPrice)
    ? formatUsd(childCost, locale)
    : gt("Unpriced");

  const controlContent = (
    <>
      <CoinsIcon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
      <span className={cn(THREAD_DETAILS_PANEL_LABEL_CLASS, "min-w-0 flex-1 truncate")}>
        {gt("Thread spending")}
      </span>
      <span className="shrink-0 text-xs font-normal tabular-nums text-muted-foreground">
        {trailingLabel}
      </span>
      {ready ? (
        <ChevronRightIcon aria-hidden className={THREAD_DETAILS_PANEL_CHEVRON_CLASS} />
      ) : null}
    </>
  );

  return (
    <ThreadDetailsSection
      title={gt("Thread spending")}
      headingId="thread-details-spending"
      showHeading={false}
    >
      {ready ? (
        // The breakdown opens beside the card: growing the card in place would push it past its
        // height, and the card would then drop to a denser layout that hides this row.
        <Popover>
          <PopoverTrigger render={<ThreadDetailsControl />}>{controlContent}</PopoverTrigger>
          <PopoverPopup side="left" align="start" sideOffset={16} width="md" padding="none">
            <div className="flex max-h-[min(32rem,var(--available-height))] flex-col">
              <div className="border-b border-border/60 px-4 pt-3.5 pb-3">
                <div className="text-xs text-muted-foreground">{gt("Thread spending")}</div>
                <div className="mt-0.5 flex items-baseline justify-between gap-3">
                  <span className="text-xl font-semibold tabular-nums">{costLabel}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">{tokensLabel}</span>
                </div>
                {children.length > 0 ? (
                  <div className="mt-1 text-xs text-muted-foreground">
                    {gt("Subagents and child tasks: {cost} · {tokens}", {
                      cost: childCostLabel,
                      tokens: gt("{count} tokens", { count: formatTokens(childTokens) }),
                    })}
                  </div>
                ) : null}
              </div>
              {hasBreakdown && breakdownGroups ? (
                <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
                  <UsageCostGroups groups={breakdownGroups} variant="panel" />
                </div>
              ) : null}
              <div className="border-t border-border/60 px-4 py-2.5">
                <Link to="/usage" className="text-xs text-muted-foreground hover:text-foreground">
                  {gt("Open usage")}
                </Link>
              </div>
            </div>
          </PopoverPopup>
        </Popover>
      ) : (
        <ThreadDetailsControl disabled>{controlContent}</ThreadDetailsControl>
      )}
    </ThreadDetailsSection>
  );
}
