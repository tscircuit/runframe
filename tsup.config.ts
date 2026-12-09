import { defineConfig } from "tsup"

export default defineConfig({
  // Bundle the source-only stackup viewer and its runtime helpers so library
  // consumers do not need to install the unpublished viewer package themselves.
  noExternal: [
    "@tscircuit/pcb-stackup-viewer",
    "dompurify",
    "use-mouse-matrix-transform",
    "transformation-matrix",
  ],
})
