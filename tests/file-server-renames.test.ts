import { test } from "bun:test"
import { runIsolatedUiTest } from "./fixtures/run-isolated-ui-test"

test("the preview follows file-server renames within a poll", () =>
  runIsolatedUiTest(
    new URL("./fixtures/file-server-renames.scenario.ts", import.meta.url),
  ))
