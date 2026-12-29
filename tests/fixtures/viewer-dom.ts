import { JSDOM } from "jsdom"

// Import first in isolated viewer fixtures. Radix checks for a DOM when its
// modules load, before a test callback can install a window.
export const dom = new JSDOM('<div id="root"></div>', {
  url: "http://localhost",
  pretendToBeVisual: true,
})

const globals = [
  "window",
  "document",
  "location",
  "Element",
  "HTMLElement",
  "Node",
  "Event",
  "MouseEvent",
  "MutationObserver",
  "getComputedStyle",
  "requestAnimationFrame",
  "cancelAnimationFrame",
] as const

Object.assign(
  globalThis,
  Object.fromEntries(globals.map((key) => [key, dom.window[key]])),
  { IS_REACT_ACT_ENVIRONMENT: true },
)
