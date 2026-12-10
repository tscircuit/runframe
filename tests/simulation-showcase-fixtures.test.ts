import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { gunzipSync, strFromU8 } from "fflate"
import {
  getChannelSimulationResult,
  getEyeDiagramResult,
  getSimulationResult,
} from "@tscircuit/simulation-charts-viewer/data"

async function loadCapture(name: string): Promise<CircuitJson> {
  const bytes = new Uint8Array(
    await Bun.file(
      new URL(`../examples/assets/${name}-simulation.json.gz`, import.meta.url),
    ).arrayBuffer(),
  )
  return JSON.parse(strFromU8(gunzipSync(bytes))) as CircuitJson
}

test("the buck showcase retains startup, load response and simultaneous current readings", async () => {
  const circuitJson = await loadCapture("buck-converter")
  expect(
    circuitJson.some((record) => record.type === "schematic_component"),
  ).toBe(true)
  const result = getSimulationResult({
    circuitJson,
    simulationExperimentId: "buck-startup-load-step",
  })
  expect(
    result.series.filter((series) => series.quantity === "voltage"),
  ).toHaveLength(2)
  expect(
    result.series.filter((series) => series.quantity === "current"),
  ).toHaveLength(2)
  const output = result.series.find((series) => series.id === "buck-VOUT")!
  const load = result.series.find((series) => series.id === "buck-A_LOAD")!
  expect(output.points[0].y).toBeLessThan(0.01)
  expect(output.points.at(-1)!.y).toBeCloseTo(3.3, 1)
  expect(output.points.at(-1)!.x).toBeCloseTo(8, 10)
  expect(load.points.find((point) => point.x > 4.5)!.y).toBeCloseTo(2, 1)
  expect(load.points.find((point) => point.x > 7.5)!.y).toBeCloseTo(1, 1)
  expect(output.points.map((point) => point.x)).toEqual(
    load.points.map((point) => point.x),
  )
})

test("the RC capture matches the analytic response across the logarithmic sweep", async () => {
  const circuitJson = await loadCapture("rc-low-pass")
  const result = getSimulationResult({
    circuitJson,
    simulationExperimentId: "rc-low-pass",
  })
  expect(result.xAxis.scale).toBe("log")
  const output = result.series.find((series) => series.id === "rc-VOUT")!
  expect(output.points).toHaveLength(201)
  for (const point of output.points) {
    const expected = 1 / Math.hypot(1, 2 * Math.PI * point.x * 1000 * 100e-9)
    expect(point.y).toBeCloseTo(expected, 10)
  }
  const phase = getSimulationResult({
    circuitJson,
    simulationExperimentId: "rc-low-pass",
    acSweepView: "phase",
  })
  expect(
    phase.series.find((series) => series.id === "rc-VOUT")!.points.at(-1)!.y,
  ).toBeCloseTo(-90, 0)
})

test("the digital capture retains both endpoints and complete receiver eye windows", async () => {
  const circuitJson = await loadCapture("digital-channel")
  const waveform = getChannelSimulationResult({
    circuitJson,
    simulationId: "recorded-link",
  })
  expect(waveform.series).toHaveLength(2)
  expect(waveform.series[0].points.length).toBeGreaterThan(10000)
  expect(waveform.series[0].points.at(-1)!.x).toBeCloseTo(160e-6, 12)
  const eye = getEyeDiagramResult({
    circuitJson,
    eyeDiagramId: "recorded-receiver-eye",
  })
  expect(eye.series).toHaveLength(1)
  expect(eye.series[0].windows!.length).toBeGreaterThan(40)
  expect(eye.series[0].points).toEqual(waveform.series[1].points)
})
