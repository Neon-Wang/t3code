import { describe, expect, it } from "vite-plus/test";

import type { EnvironmentThreadShell } from "./models.ts";
import { runningSubagents } from "./waitingOn.ts";

// Only the fields runningSubagents reads; the rest of a shell does not affect it.
const child = (
  id: string,
  title: string,
  status: string,
  pendingBackgroundTasks: unknown[] = [],
): EnvironmentThreadShell =>
  ({
    environmentId: "env",
    id,
    title,
    runtime: { status, providerInstanceId: "claudeAgent" },
    modelSelection: { instanceId: "claudeAgent" },
    pendingBackgroundTasks,
  }) as unknown as EnvironmentThreadShell;

describe("runningSubagents", () => {
  it("lists working children whatever the parent is doing, and drops finished ones", () => {
    const parent = { pendingBackgroundTasks: [] };
    const running = runningSubagents(parent, [
      child("a", "Review the diff", "running"),
      child("b", "Earlier helper", "idle"),
    ]);
    expect(running.map((item) => item.title)).toEqual(["Review the diff"]);
    expect(running.every((item) => item.kind === "agent")).toBe(true);
  });

  it("is empty when the thread runs no subagents", () => {
    expect(runningSubagents({ pendingBackgroundTasks: [] }, [])).toEqual([]);
  });
});
