import { test } from "bun:test"
import { runIsolatedUiTest } from "./fixtures/run-isolated-ui-test"

test(
  "Stackup navigation and the real viewer handle board selection, units, and reruns",
  () =>
    runIsolatedUiTest(
      new URL("./fixtures/stackup-view.scenario.tsx", import.meta.url),
    ),
  25000,
)
