import { test, expect } from "bun:test"
import { runIsolatedUiTest } from "./fixtures/run-isolated-ui-test"
import {
  shouldShow,
  dismissalKey,
  indexPowerPath,
  type Finding,
  netExample,
} from "../lib/components/CircuitJsonPreview/power-inrush"

const hint: Finding = {
  type: "source_power_inrush_hint",
  message: "A supply budget is needed.",
  paths: [
    {
      switch_source_component_id: "sw",
      capacitor_source_component_ids: ["C"],
      capacitance: 100e-6,
    },
  ],
}

test("rearm from the dismissed baseline and never hide warnings", () => {
  const baseline = [100e-6]
  const larger = (uF: number) => ({
    ...hint,
    paths: [{ ...hint.paths[0], capacitance: uF * 1e-6 }],
  })
  expect(shouldShow(larger(110), baseline)).toBe(false)
  expect(shouldShow(larger(124), baseline)).toBe(false)
  expect(shouldShow(larger(125), baseline)).toBe(true)
  expect(
    shouldShow({ ...hint, type: "source_power_inrush_warning" }, baseline),
  ).toBe(true)
})

test("dismissals follow electrical settings across reference changes", () => {
  const key = (name: string, mpn: string, limit: number) => {
    const json = [
      {
        type: "source_component" as const,
        ftype: "simple_chip" as const,
        name,
        manufacturer_part_number: mpn,
        source_component_id: "sw",
      },
    ]
    return dismissalKey(
      { ...hint, paths: [{ ...hint.paths[0], nominal_current_limit: limit }] },
      indexPowerPath(json),
      json,
    )
  }
  expect(key("U11", "variant1", 3.6)).toBe(key("U99", "variant1", 3.6))
  expect(key("U11", "variant2", 3.6)).not.toBe(key("U11", "variant1", 3.6))
  expect(key("U11", "variant1", 2)).not.toBe(key("U11", "variant1", 3.6))
})

test("flat net examples use units and preserve zero charging current", () => {
  expect(
    netExample({
      name: "PD_LOAD",
      sourceNetId: "in",
      nominalVoltage: 9,
      maxChargingCurrent: 0,
      maxSlewRate: 500,
      minPrechargeResistance: 15,
    }),
  ).toBe(
    '<net name="PD_LOAD" nominalVoltage="9V" maxChargingCurrent="0A" maxSlewRate="500V/s" minPrechargeResistance="15ohm" />',
  )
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
