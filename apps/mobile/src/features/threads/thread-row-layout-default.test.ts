import {
  MOBILE_DEFAULT_STORED_LAYOUT,
  resolveSidebarRowLayout,
  withoutSidebarRowItem,
} from "@t3tools/client-runtime/thread-row-layout";
import { describe, expect, it } from "vite-plus/test";

import { isDefaultThreadRowLayout } from "./thread-row-layout-default";

describe("isDefaultThreadRowLayout", () => {
  it("treats the untouched layout as default after terminals are taken out of the list", () => {
    const layout = withoutSidebarRowItem(
      resolveSidebarRowLayout({}, MOBILE_DEFAULT_STORED_LAYOUT),
      "terminals",
    );
    expect(isDefaultThreadRowLayout(layout)).toBe(true);
  });

  it("is false once the layout was edited", () => {
    const edited = withoutSidebarRowItem(
      resolveSidebarRowLayout(
        { top: ["title:wrap", "time"], middle: [], bottom: [], hidden: [], keep: [] },
        MOBILE_DEFAULT_STORED_LAYOUT,
      ),
      "terminals",
    );
    expect(isDefaultThreadRowLayout(edited)).toBe(false);
  });
});
