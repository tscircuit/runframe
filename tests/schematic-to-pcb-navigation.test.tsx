import { test } from "bun:test"
import { runIsolatedUiTest } from "./fixtures/run-isolated-ui-test"

test("schematic navigation queues PCB focus, switches tabs, and honors unavailable destinations", () =>
  runIsolatedUiTest(
    new URL(
      "./fixtures/schematic-to-pcb-navigation.scenario.tsx",
      import.meta.url,
    ),
  ))
