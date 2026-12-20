import { test } from "bun:test"
import { runIsolatedUiTest } from "./fixtures/run-isolated-ui-test"

test(
  "CircuitJsonPreview surfaces warning indicator dot and warning count badge on More views / Errors",
  () =>
    runIsolatedUiTest(
      new URL("./fixtures/warning-badges-ui.scenario.tsx", import.meta.url),
    ),
  25000,
)
