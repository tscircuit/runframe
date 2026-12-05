import { test } from "bun:test"
import { runIsolatedUiTest } from "./fixtures/run-isolated-ui-test"

test(
  "Runframe uses the standalone simulation viewer for saved results and execution states",
  () =>
    runIsolatedUiTest(
      new URL(
        "./fixtures/analog-simulation-viewer.scenario.tsx",
        import.meta.url,
      ),
    ),
  { timeout: 30000 },
)
