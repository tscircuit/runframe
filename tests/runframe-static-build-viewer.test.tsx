import { test } from "bun:test"
import { runIsolatedUiTest } from "./fixtures/run-isolated-ui-test"

test(
  "static build previews follow the selected circuit across loads and retries",
  () =>
    runIsolatedUiTest(
      new URL("./fixtures/static-build-viewer.scenario.tsx", import.meta.url),
    ),
  { timeout: 30000 },
)
