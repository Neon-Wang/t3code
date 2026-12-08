import { describe, expect, it } from "vite-plus/test";

import {
  availableProjectKeys,
  decodeProjectFilterGroups,
  encodeProjectFilterGroups,
  invertProjectSelection,
  selectProjectScope,
  toggleProjectSelection,
} from "./projectFilterGroups.ts";

describe("project filter selection", () => {
  const pickableKeys = new Set(["local:work", "remote:work", "local:personal"]);

  it("replaces or toggles the selected project without conflating environments", () => {
    expect(selectProjectScope(["local:work"], "remote:work", "replace")).toEqual(["remote:work"]);
    expect(selectProjectScope(["local:work"], "remote:work", "toggle")).toEqual([
      "local:work",
      "remote:work",
    ]);
    expect(selectProjectScope(["local:work", "remote:work"], "local:work", "toggle")).toEqual([
      "remote:work",
    ]);
  });

  it("inverts within pickable projects, treating an empty scope as all projects", () => {
    expect(invertProjectSelection(["local:work", "local:archived"], pickableKeys)).toEqual([
      "remote:work",
      "local:personal",
    ]);
    expect(invertProjectSelection([...pickableKeys], pickableKeys)).toEqual([]);
    expect(invertProjectSelection([], pickableKeys)).toEqual([]);
  });

  it("adds the rest of a partially selected group and removes a fully selected group", () => {
    const group = ["local:work", "remote:work"];
    const selected = toggleProjectSelection(["local:work", "local:personal"], group);
    expect(selected).toEqual(["local:work", "local:personal", "remote:work"]);
    expect(toggleProjectSelection(selected, group)).toEqual(["local:personal"]);
    expect(toggleProjectSelection(group, group)).toEqual([]);
  });

  it("omits unavailable project keys without changing the saved group", () => {
    const saved = ["local:removed", "remote:work", "local:hidden", "local:archived"];
    expect(availableProjectKeys(saved, pickableKeys)).toEqual(["remote:work"]);
    expect(availableProjectKeys(saved, new Set())).toEqual([]);
    expect(saved).toHaveLength(4);
  });
});

describe("project group preference", () => {
  it("round-trips the versioned groups and treats missing or malformed data as empty", () => {
    const group = {
      id: "work",
      name: "Work",
      projectKeys: ["local:work", "remote:work"] as const,
      createdAt: "2026-12-08T10:00:00.000Z",
    };
    const encoded = encodeProjectFilterGroups([group]);
    expect(encoded).toEqual({ version: 1, groups: [group] });
    expect(decodeProjectFilterGroups(JSON.parse(JSON.stringify(encoded)))).toEqual([group]);
    expect(decodeProjectFilterGroups(undefined)).toEqual([]);
    expect(decodeProjectFilterGroups({ ...encoded, version: 2 })).toEqual([]);
    expect(
      decodeProjectFilterGroups({ ...encoded, groups: [{ ...group, projectKeys: [] }] }),
    ).toEqual([]);
    expect(
      decodeProjectFilterGroups({ ...encoded, groups: [{ ...group, createdAt: "yesterday" }] }),
    ).toEqual([]);
  });
});
