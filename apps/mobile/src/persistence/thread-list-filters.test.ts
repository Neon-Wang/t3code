import {
  decodeProjectFilterGroups,
  encodeProjectFilterGroups,
} from "@t3tools/client-runtime/state/project-filter-groups";
import { describe, expect, it } from "vite-plus/test";

import { readThreadListFilters } from "./thread-list-filters";

describe("readThreadListFilters", () => {
  it("migrates a legacy single projectKey into the projectKeys set", () => {
    expect(readThreadListFilters({ environmentId: null, projectKey: "env:project-a" })).toEqual({
      environmentId: null,
      projectKeys: ["env:project-a"],
    });
  });

  it("migrates a legacy null projectKey into an empty set", () => {
    expect(readThreadListFilters({ environmentId: null, projectKey: null })).toEqual({
      environmentId: null,
      projectKeys: [],
    });
  });

  it("keeps the projectKeys set as stored", () => {
    const filters = { environmentId: null, projectKeys: ["a", "b"] };
    expect(readThreadListFilters(filters)).toEqual(filters);
  });

  it("drops a malformed value", () => {
    expect(readThreadListFilters({ projectKeys: [1] })).toBeUndefined();
    expect(readThreadListFilters(null)).toBeUndefined();
  });
});

describe("project filter groups encoding", () => {
  const groups = [
    { id: "g1", name: "Work", projectKeys: ["a", "b"], createdAt: "2026-12-01T00:00:00.000Z" },
  ] as const;

  it("round-trips valid groups", () => {
    const encoded = encodeProjectFilterGroups(groups);
    expect(encoded.version).toBe(1);
    expect(decodeProjectFilterGroups(encoded)).toEqual(groups);
  });

  it("decodes an invalid value to an empty list", () => {
    expect(decodeProjectFilterGroups({ version: 2, groups: "x" })).toEqual([]);
  });
});
