import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { runningSubagents, waitingOn } from "@t3tools/client-runtime/state/waiting-on";
import { ActivityIcon, BotIcon, CircleDotDashedIcon, TerminalIcon } from "lucide-react";
import type { ReactNode } from "react";

import { useGT, useMessages } from "gt-react";
import { waitingOnSubagentsLabel } from "@t3tools/client-runtime/state/subagentRuntime";
import { cn } from "../../lib/utils";
import { shouldShowInstanceBadge } from "../../providerInstances";
import { useActiveChildThreads } from "../../state/threads";
import type { SidebarThreadSummary } from "../../types";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import type { SidebarProviderEntry } from "./SidebarThreadRow";

type WaitingOnItem = ReturnType<typeof waitingOn>[number];

const MAX_LEAD_ICONS = 3;

/**
 * What a waiting thread waits on: its running subagents and delegated tasks, then the background
 * work it holds for. A thread blocked on a wait has no roster, so its children come from the shells.
 */
function useWaitingOn(thread: SidebarThreadSummary): ReadonlyArray<WaitingOnItem> {
  const children = useActiveChildThreads(scopeThreadRef(thread.environmentId, thread.id));
  return waitingOn(thread, children);
}

function WaitingOnIcon(props: {
  item: WaitingOnItem;
  providerEntryByInstanceId: ReadonlyMap<string, SidebarProviderEntry>;
  className: string;
}) {
  const entry =
    props.item.providerInstanceId === null
      ? undefined
      : props.providerEntryByInstanceId.get(props.item.providerInstanceId);
  if (props.item.kind === "agent" && entry) {
    return (
      <ProviderInstanceIcon
        driverKind={entry.driverKind}
        displayName={entry.displayName}
        accentColor={entry.accentColor}
        acpRegistryAgentId={entry.acpRegistryAgentId}
        acpRegistryIconUrl={entry.acpRegistryIconUrl}
        showBadge={shouldShowInstanceBadge(entry, props.providerEntryByInstanceId.values())}
        size="compact"
        iconClassName={props.className}
      />
    );
  }
  const Icon =
    props.item.kind === "command"
      ? TerminalIcon
      : props.item.kind === "monitor"
        ? ActivityIcon
        : CircleDotDashedIcon;
  return <Icon aria-hidden className={cn("shrink-0", props.className)} />;
}

/** The waiting status's icon: who the thread waits on, or `fallback` when the roster is empty. */
export function SidebarWaitingLead(props: {
  thread: SidebarThreadSummary;
  providerEntryByInstanceId: ReadonlyMap<string, SidebarProviderEntry>;
  iconClassName: string;
  fallback: ReactNode;
}) {
  const m = useMessages();
  const items = useWaitingOn(props.thread);
  if (items.length === 0) return props.fallback;
  const hidden = items.length - MAX_LEAD_ICONS;
  return (
    <span
      aria-label={
        items.every((item) => item.kind === "agent")
          ? waitingOnSubagentsLabel(items.length, m)
          : items.map((item) => item.title).join(", ")
      }
      className="inline-flex shrink-0 items-center gap-1"
    >
      {items.slice(0, MAX_LEAD_ICONS).map((item) => (
        <WaitingOnIcon
          key={item.key}
          item={item}
          providerEntryByInstanceId={props.providerEntryByInstanceId}
          className={props.iconClassName}
        />
      ))}
      {hidden > 0 ? <span className="tabular-nums">+{hidden}</span> : null}
    </span>
  );
}

/** Rows for the thread hover card, one per thing the thread waits on. */
export function SidebarWaitingDetails(props: {
  thread: SidebarThreadSummary;
  providerEntryByInstanceId: ReadonlyMap<string, SidebarProviderEntry>;
}) {
  const gt = useGT();
  const items = useWaitingOn(props.thread);
  return items.map((item) => {
    const entry =
      item.providerInstanceId === null
        ? undefined
        : props.providerEntryByInstanceId.get(item.providerInstanceId);
    return (
      <div key={item.key} className="flex min-w-0 items-center gap-2">
        <WaitingOnIcon
          item={item}
          providerEntryByInstanceId={props.providerEntryByInstanceId}
          className="size-3"
        />
        <div className="min-w-0 truncate text-foreground/75">
          {gt("Waiting on {title}", { title: item.title })}
          {entry ? <span className="text-muted-foreground"> · {entry.displayName}</span> : null}
        </div>
      </div>
    );
  });
}

/**
 * True when everything the thread waits on is its own subagents. The card then reads as working:
 * the subagent line already names who is busy, so "Waiting" would undersell it.
 */
export function useWaitsOnlyOnSubagents(thread: SidebarThreadSummary): boolean {
  const items = useWaitingOn(thread);
  return items.length > 0 && items.every((item) => item.kind === "agent");
}

/** The card's subagent line: which subagents the thread is running right now, one icon each. */
export function SidebarSubagentLine(props: {
  thread: SidebarThreadSummary;
  providerEntryByInstanceId: ReadonlyMap<string, SidebarProviderEntry>;
}) {
  const gt = useGT();
  const children = useActiveChildThreads(
    scopeThreadRef(props.thread.environmentId, props.thread.id),
  );
  const agents = runningSubagents(props.thread, children);
  return (
    <div className="mt-0.5 flex h-4 min-w-0 items-center gap-1.5 text-secondary-label text-xs">
      <span className="inline-flex w-4 shrink-0 justify-center">
        <BotIcon aria-hidden className={cn("size-3", agents.length === 0 && "opacity-50")} />
      </span>
      {agents.length === 0 ? (
        <span className="min-w-0 flex-1 truncate opacity-60">{gt("No subagents running")}</span>
      ) : (
        <>
          <span className="min-w-0 shrink truncate">{gt("Subagents running")}</span>
          {/* Icons come first: the label truncates before any icon is dropped. */}
          <span
            aria-label={agents.map((item) => item.title).join(", ")}
            className="inline-flex min-w-0 shrink-0 items-center gap-1 overflow-hidden"
          >
            {agents.map((item) => (
              <WaitingOnIcon
                key={item.key}
                item={item}
                providerEntryByInstanceId={props.providerEntryByInstanceId}
                className="size-3"
              />
            ))}
          </span>
        </>
      )}
    </div>
  );
}
