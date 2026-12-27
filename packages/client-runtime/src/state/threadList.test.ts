import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import type { EnvironmentThreadShell } from "./models.ts";
import { partitionThreadList, type PartitionableThread } from "./threadList.ts";

function shell(id: string, snoozedUntil: string | null): EnvironmentThreadShell {
  const thread: Partial<EnvironmentThreadShell> = {
    id: ThreadId.make(id),
    environmentId: EnvironmentId.make("env-a"),
    projectId: ProjectId.make("project-a"),
    title: id,
    updatedAt: "2026-04-10T00:00:00.000Z",
    archivedAt: null,
    lineage: { parentThreadId: null, relationshipToParent: null, rootThreadId: ThreadId.make(id) },
    snoozedUntil,
  };
  return thread as EnvironmentThreadShell;
}

describe("partitionThreadList", () => {
  it("keeps pins out of the filtered project rows and restores send order on unpin", () => {
    const environmentId = EnvironmentId.make("env-a");
    const projectId = ProjectId.make("project-a");
    const at = (hour: number) => `2026-04-10T0${hour}:00:00.000Z`;
    const thread = (name: string, sentHour: number): PartitionableThread => {
      const id = ThreadId.make(name);
      return {
        id,
        environmentId,
        projectId,
        lineage: { parentThreadId: null, relationshipToParent: null, rootThreadId: id },
        createdAt: at(0),
        updatedAt: at(4),
        latestUserMessageAt: at(sentHour),
        latestUserAuthoredMessageAt: at(sentHour),
        interactionMode: "default",
        handoff: null,
        latestRun: null,
        runtime: null,
        hasActionableProposedPlan: false,
        hasPendingApprovals: false,
        hasPendingUserInput: false,
        archivedAt: null,
        settledAt: null,
        settledOverride: null,
        unsettledAt: null,
        snoozedAt: null,
        snoozedUntil: null,
        pinnedAt: null,
        pinOrderKey: null,
        activeOrderKey: null,
      };
    };
    const older = thread("older", 1);
    const middle = thread("middle", 2);
    const newest = thread("newest", 3);
    const otherProjectPin = {
      ...thread("other-project", 4),
      projectId: ProjectId.make("project-b"),
      pinnedAt: at(4),
    };
    const partition = (pinnedAt: string | null) =>
      partitionThreadList({
        threads: [older, { ...middle, pinnedAt }, otherProjectPin, newest],
        now: at(5),
        scopedProjectKeys: new Set([`${environmentId}:${projectId}`]),
        sortActiveBySend: true,
      });

    const pinned = partition(at(4));
    expect(pinned.pinnedThreads.map((row) => row.id)).toEqual([middle.id]);
    expect(pinned.activeThreads.map((row) => row.id)).toEqual([newest.id, older.id]);

    const unpinned = partition(null);
    expect(unpinned.pinnedThreads).toEqual([]);
    expect(unpinned.activeThreads.map((row) => row.id)).toEqual([newest.id, middle.id, older.id]);
  });

  it("orders snoozed threads by wake time, missing or invalid wakes first, ties in input order", () => {
    const partition = partitionThreadList({
      threads: [
        shell("late", "2026-04-12T09:00:00.000Z"),
        shell("tie-a", "2026-04-11T09:00:00.000Z"),
        shell("invalid", "not a date"),
        shell("early", "2026-04-10T13:00:00.000Z"),
        shell("tie-b", "2026-04-11T09:00:00.000Z"),
        shell("missing", null),
      ],
      now: "2026-04-10T12:00:00.000Z",
      overrideThread: (thread) => ({ section: "snoozed", thread }),
    });

    expect(partition.snoozedThreads.map((thread) => thread.id)).toEqual([
      "invalid",
      "missing",
      "early",
      "tie-a",
      "tie-b",
      "late",
    ]);
  });
});
