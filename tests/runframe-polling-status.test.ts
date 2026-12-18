import { test } from "bun:test"
import { runIsolatedUiTest } from "./fixtures/run-isolated-ui-test"

test(
  "RunFrame recovers its connection indicator after the dev server returns",
  () =>
    runIsolatedUiTest(
      new URL("./fixtures/runframe-polling-status.ts", import.meta.url),
    ),
  { timeout: 30000 },
)
