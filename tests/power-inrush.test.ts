import { test, expect } from "bun:test"
import { runIsolatedUiTest } from "./fixtures/run-isolated-ui-test"
import {
  getFindings,
  netExample,
} from "../lib/components/CircuitJsonPreview/power-inrush"
import type { CircuitJson } from "circuit-json"

test("a saved inrush warning needs no declared current or voltage", () => {
  const saved = {
    type: "source_power_inrush_warning",
    warning_type: "source_power_inrush_warning",
    source_power_inrush_warning_id: "source_power_inrush_warning_sw",
    message: "High inrush current may occur at switch-on.",
    paths: [
      {
        switch_source_component_id: "sw",
        capacitor_source_component_ids: ["C"],
        capacitance: 100e-6,
      },
    ],
  }
  expect(getFindings([saved] as CircuitJson)).toEqual([saved])
})

test("an incomplete export without a usable charging path does not break the preview", () => {
  const incomplete = { type: "source_power_inrush_warning", paths: [] }
  expect(getFindings([incomplete] as CircuitJson)).toEqual([])
})

test("flat net examples use units and preserve zero charging current", () => {
  expect(
    netExample({
      name: "PD_LOAD",
      sourceNetId: "in",
      nominalVoltage: 9,
      maxChargingCurrent: 0,
    }),
  ).toBe('<net name="PD_LOAD" nominalVoltage="9V" maxChargingCurrent="0A" />')
})

test("current-only JSX does not invent a nominal voltage", () => {
  expect(
    netExample({ name: "VMOTOR", sourceNetId: "out", maxChargingCurrent: 0.8 }),
  ).toBe('<net name="VMOTOR" maxChargingCurrent="0.8A" />')
})

test(
  "the notice previews before applying and can focus the path",
  () =>
    runIsolatedUiTest(
      new URL("./fixtures/power-inrush.scenario.tsx", import.meta.url),
    ),
  25000,
)
