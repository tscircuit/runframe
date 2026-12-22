import { test, expect, mock } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { JSDOM } from "jsdom"
import { act } from "react"
import { createRoot } from "react-dom/client"

const possible = {
  type: "source_power_inrush_warning",
  warning_type: "source_power_inrush_warning",
  message:
    "VMOTOR has 613.1 µF behind U11. High inrush current may occur at switch-on.",
  paths: [
    {
      input_source_net_id: "in",
      output_source_net_id: "out",
      switch_source_component_id: "u",
      setting_source_component_id: "r",
      capacitor_source_component_ids: ["c"],
      capacitance: 613.1e-6,
    },
  ],
}
const overBudget = {
  ...possible,
  message: "The switch allows more than 3 A.",
}

test("show a warning before any edits, preview the budget and focus the path", async () => {
  const dom = new JSDOM('<div id="root"></div>', {
    url: "https://example.test/",
  })
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    FormData: dom.window.FormData,
    IS_REACT_ACT_ENVIRONMENT: true,
  })
  const json = [
    {
      type: "source_net",
      name: "PD_LOAD",
      source_net_id: "in",
      member_source_group_ids: [],
    },
    {
      type: "source_net",
      name: "VMOTOR",
      source_net_id: "out",
      member_source_group_ids: [],
    },
    ...["U11", "R142", "C1"].map((name, i) => ({
      type: "source_component",
      source_component_id: ["u", "r", "c"][i],
      name,
    })),
  ]
  mock.module("@tscircuit/checks", () => ({
    checkPowerInrush: (graph: typeof json) =>
      "nominal_voltage" in graph[0] &&
      graph[0].nominal_voltage === 9 &&
      "max_charging_current" in graph[0] &&
      graph[0].max_charging_current === 3
        ? [overBudget]
        : [possible],
  }))
  const { PowerInrushNotice } = await import(
    "../../lib/components/CircuitJsonPreview/PowerInrushNotice"
  )
  const root = createRoot(document.getElementById("root")!)
  const edited = mock(() => {})
  const focused = mock(() => {})
  const render = async (data: unknown[]) =>
    act(async () =>
      root.render(
        <PowerInrushNotice
          circuitJson={data as CircuitJson}
          onApply={edited}
          onFocus={focused}
        />,
      ),
    )
  const click = async (name: string) =>
    act(async () => {
      const button = [...document.querySelectorAll("button")].find(
        (b) => b.textContent === name,
      )
      expect(button).toBeDefined()
      button!.click()
    })
  await render(json)
  expect(document.body.textContent).toContain("Inrush warning")
  expect(document.body.textContent).toContain(possible.message)
  expect(document.body.textContent).not.toContain("Dismiss")
  await click("View path")
  await click("R142")
  expect(focused).toHaveBeenCalledWith({ source_component_id: "r" })
  await click("Set charging limits")
  const voltage = document.querySelector<HTMLInputElement>(
    'input[name="nominalVoltage"]',
  )!
  const current = document.querySelector<HTMLInputElement>(
    'input[name="maxChargingCurrent"]',
  )!
  expect(voltage.value).toBe("")
  expect(current.value).toBe("")
  voltage.value = "9"
  current.value = "3"
  await click("Preview")
  expect(document.body.textContent).toContain(
    "Warning · The switch allows more than 3 A.",
  )
  expect(document.body.textContent).toContain(
    'nominalVoltage="9V" maxChargingCurrent="3A"',
  )
  expect(json[0]).not.toHaveProperty("nominal_voltage")
  expect(json[0]).not.toHaveProperty("max_charging_current")
  expect(edited).not.toHaveBeenCalled()
  await click("Apply to net")
  expect(edited).toHaveBeenCalledWith({
    name: "PD_LOAD",
    sourceNetId: "in",
    nominalVoltage: 9,
    maxChargingCurrent: 3,
  })
  await render([...json, possible])
  expect(document.querySelectorAll('[aria-label="Power inrush"]')).toHaveLength(
    1,
  )
  expect(document.body.textContent).toContain("Inrush warning")
  const limits = { nominal_voltage: 9, max_charging_current: 3 }
  await render([
    ...json.map((e) => (e.name === "VMOTOR" ? { ...e, ...limits } : e)),
    { ...overBudget, paths: [{ ...overBudget.paths[0], ...limits }] },
  ])
  await click("Edit charging limits")
  expect([...document.querySelectorAll("input")].map((e) => e.name)).toEqual([
    "nominalVoltage",
    "maxChargingCurrent",
  ])
  await click("Preview")
  expect(document.querySelector("code")?.textContent).toBe(
    '<net name="VMOTOR" nominalVoltage="9V" maxChargingCurrent="3A" />',
  )
  await act(async () => root.unmount())
  dom.window.close()
})
