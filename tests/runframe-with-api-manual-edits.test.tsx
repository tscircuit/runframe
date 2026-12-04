import { test } from "bun:test"
import { runIsolatedUiTest } from "./fixtures/run-isolated-ui-test"

test(
  "RunFrameWithApi persists manual edits to the manual-edits JSON file without overwriting unrelated JSON files",
  () =>
    runIsolatedUiTest(
      new URL(
        "./fixtures/runframe-with-api-manual-edits.scenario.tsx",
        import.meta.url,
      ),
    ),
  { timeout: 30000 },
)
