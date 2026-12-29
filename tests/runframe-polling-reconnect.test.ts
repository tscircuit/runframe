import { test } from "bun:test"
import { runIsolatedUiTest } from "./fixtures/run-isolated-ui-test"

test("RunFrameWithApi polling recovers after dev-server restart and delivers recent events", () =>
  runIsolatedUiTest(
    new URL(
      "./fixtures/runframe-polling-reconnect.scenario.tsx",
      import.meta.url,
    ),
  ))
