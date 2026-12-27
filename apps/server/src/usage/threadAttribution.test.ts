import { ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { EMPTY_TOTALS, type UsageRecord } from "@t3tools/provider-core/server/usage";
import { expect, it } from "vite-plus/test";

import { threadAttribution } from "./threadAttribution.ts";
import { UsageAggregator } from "./usageAggregation.ts";

it("groups priced contributions from multiple threads by local day and project", () => {
  const projectId = ProjectId.make("project");
  const attribution = threadAttribution(
    ["first", "second"].map((nativeId) => ({
      id: ThreadId.make(nativeId),
      title: nativeId,
      projectId,
      projectTitle: "Project",
      parentId: null,
      deleted: 0,
      driver: "claudeAgent",
      nativeId,
    })),
    new Map(),
  );
  const aggregator = new UsageAggregator({
    sinceDay: "2026-12-06",
    untilDay: "2026-12-07",
    timeZone: "Asia/Shanghai",
    rates: new Map(),
    onContribution: attribution.add,
  });
  const firstDay = Date.parse("2026-12-06T15:59:00Z");
  const secondDay = Date.parse("2026-12-06T16:01:00Z");
  const record: UsageRecord = {
    provider: "claude",
    sessionId: "first",
    timestampMs: firstDay,
    model: "claude-sonnet-4-6",
    totals: { ...EMPTY_TOTALS, outputTokens: 100, reasoningTokens: 25 },
    reportedCostUsd: 1.25,
    speed: "standard",
    dedupeKey: "first-turn",
  };

  aggregator.add(record, "claude");
  aggregator.add(record, "claude");
  aggregator.add({ ...record, sessionId: "second", dedupeKey: "second-turn" }, "claude");
  aggregator.add({ ...record, timestampMs: secondDay, dedupeKey: null }, "claude");
  aggregator.add(
    { ...record, sessionId: "standalone", timestampMs: secondDay, dedupeKey: null },
    "claude",
  );
  aggregator.add(
    { ...record, provider: "pi", sessionId: "unmapped", timestampMs: secondDay, dedupeKey: null },
    "pi",
  );
  aggregator.finish();

  expect(attribution.projectDays()).toEqual([
    {
      day: "2026-12-07",
      projectId,
      projectTitle: "Project",
      costUsd: 1.25,
      tokens: 100,
      sources: [
        { provider: "claude", sourcePath: "claude", costUsd: 1.25, tokens: 100, hasPrice: true },
      ],
    },
    {
      day: "2026-12-07",
      projectId: null,
      projectTitle: "",
      costUsd: 2.5,
      tokens: 200,
      sources: [
        { provider: "claude", sourcePath: "claude", costUsd: 1.25, tokens: 100, hasPrice: true },
        { provider: "pi", sourcePath: "pi", costUsd: 1.25, tokens: 100, hasPrice: true },
      ],
    },
    {
      day: "2026-12-06",
      projectId,
      projectTitle: "Project",
      costUsd: 2.5,
      tokens: 200,
      sources: [
        { provider: "claude", sourcePath: "claude", costUsd: 2.5, tokens: 200, hasPrice: true },
      ],
    },
  ]);
});
