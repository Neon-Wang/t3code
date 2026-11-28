import { rankedCostGroups, type UsageCostGroup } from "@t3tools/shared/usageMerge";
import { formatUsd, formatTokens } from "@t3tools/shared/usageFormat";
import { Link } from "@tanstack/react-router";
import { useGT, useLocale } from "gt-react";
import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "../../lib/utils";
import { InlineButton } from "../ui/button";

export function UsageCostGroups({
  groups,
  variant = "default",
}: {
  groups: ReadonlyMap<string, UsageCostGroup>;
  variant?: "default" | "panel";
}) {
  const [limit, setLimit] = useState(30);
  const gt = useGT();
  const isPanel = variant === "panel";
  return (
    <ul className={cn("min-w-0", isPanel ? "flex flex-col gap-0.5 text-xs" : "text-sm")}>
      {rankedCostGroups(groups)
        .slice(0, limit)
        .map((row) => (
          <CostRow key={row.key} row={row} variant={variant} />
        ))}
      {groups.size > limit && (
        <li className={cn(isPanel && "px-2.5 py-0.5")}>
          <InlineButton onClick={() => setLimit(limit + 30)}>{gt("Show more")}</InlineButton>
        </li>
      )}
    </ul>
  );
}

function CostRow({ row, variant }: { row: UsageCostGroup; variant: "default" | "panel" }) {
  const gt = useGT();
  const locale = useLocale();
  const [expanded, setExpanded] = useState(false);
  const isPanel = variant === "panel";
  const label =
    row.kind === "outside"
      ? gt("Outside T3")
      : row.kind === "unsupported"
        ? gt("Cannot match thread: {provider}", { provider: row.label })
        : row.kind === "deleted"
          ? gt("Deleted thread")
          : row.kind === "main"
            ? gt("Main agent")
            : row.label;
  return (
    <li className={cn(!isPanel && "border-b border-border/50 py-1")}>
      <div
        className={cn(
          "flex min-w-0 items-center",
          isPanel
            ? "h-7 gap-1.5 rounded-lg px-2 text-foreground/80 hover:bg-black/[0.035] dark:hover:bg-white/[0.08]"
            : "gap-2",
        )}
      >
        {row.children.size > 0 ? (
          <button
            type="button"
            aria-label={label}
            aria-expanded={expanded}
            className={cn(
              "inline-flex shrink-0 cursor-pointer items-center justify-center text-muted-foreground hover:text-foreground",
              isPanel ? "size-4 rounded" : "size-5",
            )}
            onClick={() => setExpanded(!expanded)}
          >
            <ChevronRightIcon
              aria-hidden
              className={cn("size-3.5 transition-transform", expanded && "rotate-90")}
            />
          </button>
        ) : isPanel ? (
          <span
            aria-hidden
            className="size-1.5 shrink-0 rounded-full bg-muted-foreground/35 ms-1 me-1.5"
          />
        ) : null}
        {row.threadId ? (
          <Link
            className="min-w-0 flex-1 truncate hover:underline"
            to="/$environmentId/$threadId"
            params={{ environmentId: row.environmentId, threadId: row.threadId }}
          >
            {label}
          </Link>
        ) : (
          <span className="min-w-0 flex-1 truncate">{label}</span>
        )}
        <span
          className={cn(
            "whitespace-nowrap tabular-nums",
            isPanel && "text-2xs text-muted-foreground",
          )}
        >
          {row.hasPrice ? formatUsd(row.costUsd, locale) : gt("Unpriced")}
          {isPanel
            ? ` · ${formatTokens(row.tokens)}`
            : ` · ${gt("{count} tokens", { count: formatTokens(row.tokens) })}`}
        </span>
      </div>
      {expanded && (
        <div className={cn(isPanel ? "ms-3 mt-0.5" : "ms-3")}>
          <UsageCostGroups groups={row.children} variant={variant} />
        </div>
      )}
    </li>
  );
}
