import {
  isDefaultSidebarRowLayout,
  MOBILE_DEFAULT_STORED_LAYOUT,
  type SidebarRowLayout,
} from "@t3tools/client-runtime/thread-row-layout";

// useThreadRowLayout moves "terminals" to the end of the hidden line, so the default it is
// compared with has to list it there too.
const THREAD_LIST_DEFAULT_LAYOUT = {
  ...MOBILE_DEFAULT_STORED_LAYOUT,
  hidden: [
    ...(MOBILE_DEFAULT_STORED_LAYOUT.hidden ?? []).filter((token) => token !== "terminals"),
    "terminals",
  ],
};

/** True while the layout is what a device that never edited its thread rows gets. */
export function isDefaultThreadRowLayout(layout: SidebarRowLayout) {
  return isDefaultSidebarRowLayout(layout, THREAD_LIST_DEFAULT_LAYOUT);
}
