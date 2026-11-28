import {
  AuthDiagnosticsReadScope,
  UsageDay,
  type EnvironmentId,
  type ThreadId,
} from "@t3tools/contracts";
import { useAtomValue } from "@effect/atom-react";
import { formatTokens, formatUsd, makeWindow } from "@t3tools/shared/usageFormat";
import { groupThreadCosts } from "@t3tools/shared/usageMerge";
import { Link } from "@tanstack/react-router";
import { useGT, useLocale } from "gt-react";
import { ChevronDownIcon, CoinsIcon } from "lucide-react";
import { useState } from "react";

import { cn } from "../../lib/utils";
import { useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { UsageCostGroups } from "../usage/UsageCostGroups";
import { ThreadDetailsControl } from "./ThreadDetailsControl";
import { ThreadDetailsSection } from "./ThreadDetailsSection";
import {
  THREAD_DETAILS_PANEL_CHEVRON_CLASS,
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LABEL_CLASS,
} from "./threadDetailsPanelStyles";

export function ThreadDetailsCost({
  threadId,
  environmentId,
}: {
  threadId: ThreadId;
  environmentId: EnvironmentId;
}) {
  const gt = useGT();
  const locale = useLocale();
  const [expanded, setExpanded] = useState(false);
  const modelFilter = useAtomValue(serverEnvironment.usageModelFilterAtom(environmentId));
  const allowed = useEnvironmentScope(environmentId, AuthDiagnosticsReadScope);
  const usage = useEnvironmentQuery(
    allowed
      ? serverEnvironment.usageSummary({
          environmentId,
          input: {
            ...makeWindow(1),
            sinceDay: UsageDay.make("1970-01-01"),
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
  const tooltipDetails =
    usage.data && rows ? (
      <>
        <span className="text-foreground">
          {gt("{label}: {value}", {
            label: gt("Thread spending"),
            value: `${costLabel} · ${tokensLabel}`,
          })}
        </span>
        {children.length > 0 ? (
          <span className="text-muted-foreground">
            {gt("Subagents and child tasks: {cost} · {tokens}", {
              cost: children.some((child) => child.hasPrice)
                ? formatUsd(childCost, locale)
                : gt("Unpriced"),
              tokens: gt("{count} tokens", { count: formatTokens(childTokens) }),
            })}
          </span>
        ) : null}
        {!hasBreakdown ? <span className="text-muted-foreground">{gt("Open usage")}</span> : null}
      </>
    ) : null;

  const controlContent = (
    <>
      <CoinsIcon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
      <span className={cn(THREAD_DETAILS_PANEL_LABEL_CLASS, "min-w-0 flex-1 truncate")}>
        {gt("Thread spending")}
      </span>
      <span className="shrink-0 text-xs font-normal tabular-nums text-muted-foreground">
        {trailingLabel}
      </span>
      {hasBreakdown ? (
        <ChevronDownIcon
          aria-hidden
          className={cn(
            THREAD_DETAILS_PANEL_CHEVRON_CLASS,
            "transition-transform",
            !expanded && "-rotate-90",
          )}
        />
      ) : null}
    </>
  );

  return (
    <ThreadDetailsSection
      title={gt("Thread spending")}
      headingId="thread-details-spending"
      showHeading={false}
    >
      <div>
        {tooltipDetails ? (
          <Tooltip>
            <TooltipTrigger
              delay={200}
              render={
                hasBreakdown ? (
                  <ThreadDetailsControl
                    aria-expanded={expanded}
                    onClick={() => setExpanded((value) => !value)}
                  />
                ) : (
                  <ThreadDetailsControl render={<Link to="/usage" />} />
                )
              }
            >
              {controlContent}
            </TooltipTrigger>
            <TooltipPopup side="left" sideOffset={16}>
              <div className="flex flex-col gap-0.5">{tooltipDetails}</div>
            </TooltipPopup>
          </Tooltip>
        ) : (
          <ThreadDetailsControl disabled>{controlContent}</ThreadDetailsControl>
        )}
        {expanded && breakdownGroups ? (
          <div className="mt-0.5 ps-4">
            <UsageCostGroups groups={breakdownGroups} variant="panel" />
          </div>
        ) : null}
      </div>
    </ThreadDetailsSection>
  );
}
