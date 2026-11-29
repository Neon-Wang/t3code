import { describe, expect, it } from "vite-plus/test";

import { threadUsageWindowDays } from "./ThreadDetailsCost";

describe("threadUsageWindowDays", () => {
  const now = Date.parse("2026-11-29T12:00:00Z");

  it("covers the day before creation through today, not every transcript ever written", () => {
    // Created three and a half days ago: four calendar days plus one day of time-zone slack.
    expect(threadUsageWindowDays("2026-11-26T00:00:00Z", now)).toBe(6);
    expect(threadUsageWindowDays("2026-11-29T11:59:00Z", now)).toBe(3);
  });

  it("falls back to today for an unreadable timestamp", () => {
    expect(threadUsageWindowDays("not a date", now)).toBe(1);
  });
});
