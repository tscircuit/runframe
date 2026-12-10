import { expect, mock, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { JSDOM } from "jsdom"
import { act } from "react"
import { createRoot } from "react-dom/client"
import results from "../../examples/assets/simulation-results.json"

mock.module("posthog-js", () => ({
  default: { init() {}, identify() {}, capture() {}, captureException() {} },
}))
mock.module("@tscircuit/3d-viewer", () => ({ CadViewer: () => null }))
mock.module("@tscircuit/pcb-viewer", () => ({
  PCBViewer: () => null,
  usePcbViewerController: () => ({ controller: {}, focusPcbComponent() {} }),
}))
mock.module("@tscircuit/schematic-viewer", () => ({
  SchematicViewer: () => <div data-testid="schematic-viewer" />,
  AnalogSimulationViewer: () => (
    <div data-testid="combined-simulation-viewer" />
  ),
  useSchematicViewerController: () => ({
    controller: {},
    focusSchematicComponent() {},
  }),
}))
mock.module("@tscircuit/assembly-viewer", () => ({
  AssemblyViewer: () => null,
  PinoutViewer: () => null,
}))
mock.module("lib/components/PcbViewerWithContainerHeight", () => ({
  PcbViewerWithContainerHeight: () => null,
}))

async function renderSimulationPreview({
  root,
  circuitJson,
  isRunningCode = false,
  showSchematicInSimulation,
  hideSchematicInAnalogSimulation,
}: {
  root: ReturnType<typeof createRoot>
  circuitJson: CircuitJson | null
  isRunningCode?: boolean
  showSchematicInSimulation?: boolean
  hideSchematicInAnalogSimulation?: boolean
}) {
  const { CircuitJsonPreview } = await import(
    "../../lib/components/CircuitJsonPreview/CircuitJsonPreview"
  )
  await act(async () =>
    root.render(
      <CircuitJsonPreview
        circuitJson={circuitJson}
        isRunningCode={isRunningCode}
        availableTabs={["analog_simulation"]}
        defaultActiveTab="analog_simulation"
        allowSelectingVersion={false}
        showToggleFullScreen={false}
        showSchematicInSimulation={showSchematicInSimulation}
        hideSchematicInAnalogSimulation={hideSchematicInAnalogSimulation}
      />,
    ),
  )
}

test("the real viewer renders results, inspection, loading, errors and replacements inside Runframe", async () => {
  const dom = new JSDOM('<div id="root"></div>', {
    url: "https://host.example/",
    pretendToBeVisual: true,
  })
  for (const key of [
    "window",
    "document",
    "location",
    "localStorage",
    "Element",
    "HTMLElement",
    "HTMLInputElement",
    "Node",
    "Event",
    "CustomEvent",
    "NodeFilter",
    "MouseEvent",
    "KeyboardEvent",
    "MutationObserver",
    "getComputedStyle",
    "requestAnimationFrame",
    "cancelAnimationFrame",
  ])
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value: Reflect.get(dom.window, key),
    })
  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
  })
  const root = createRoot(document.getElementById("root")!)
  try {
    const transient = results.transient as CircuitJson
    const pending = transient.filter(
      (record) => record.type === "simulation_experiment",
    )
    await renderSimulationPreview({
      root,
      circuitJson: pending,
      isRunningCode: true,
    })
    expect(
      document.querySelector('.simv [role="status"]')?.textContent,
    ).toContain("Running simulation")
    expect(document.querySelector(".simv-plot")).toBeNull()

    await renderSimulationPreview({ root, circuitJson: transient })
    expect(document.querySelectorAll(".simv-plot svg")).toHaveLength(2)
    expect(document.querySelector(".simv img")).toBeNull()
    expect(
      document.querySelector('[data-testid="schematic-viewer"]'),
    ).toBeNull()
    const inspector = document.querySelector(
      '[aria-label^="Voltage sample inspector"]',
    )!
    await act(async () => {
      inspector.dispatchEvent(
        new KeyboardEvent("keydown", { key: "End", bubbles: true }),
      )
    })
    expect(
      document.querySelector('[aria-label="Voltage sample coordinate"]')
        ?.textContent,
    ).toContain("4 ms")
    expect(document.querySelectorAll('[data-cursor="sample"]')).toHaveLength(2)
    expect(document.querySelectorAll(".simv button")).toHaveLength(3)
    expect(document.querySelectorAll(".simv-unpin")).toHaveLength(1)
    // JSDOM has no layout; provide plot bounds for pointer coordinates.
    for (const plot of document.querySelectorAll<SVGSVGElement>(
      ".simv-plot svg",
    ))
      plot.getBoundingClientRect = () => new dom.window.DOMRect(0, 0, 800, 260)
    await act(async () => {
      document
        .querySelector(".simv-plot svg")!
        .dispatchEvent(
          new MouseEvent("click", { clientX: 60, clientY: 75, bubbles: true }),
        )
    })
    expect(document.querySelectorAll('[data-cursor="sample"]')).toHaveLength(2)
    expect(
      document.querySelector('[aria-label="Voltage sample coordinate"]')
        ?.textContent,
    ).toBe("0 s")
    await act(async () => {
      document
        .querySelectorAll(".simv-plot svg")[1]!
        .dispatchEvent(
          new MouseEvent("click", { clientX: 60, clientY: 75, bubbles: true }),
        )
    })
    expect(document.querySelectorAll('[data-cursor="sample"]')).toHaveLength(2)
    await act(async () => {
      document.querySelector<HTMLButtonElement>(".simv-unpin")!.click()
    })
    expect(document.querySelectorAll('[data-cursor="sample"]')).toHaveLength(0)
    expect(document.querySelectorAll(".simv-unpin")).toHaveLength(0)
    await act(async () => {
      inspector.dispatchEvent(
        new KeyboardEvent("keydown", { key: "End", bubbles: true }),
      )
    })
    const trace = document.querySelector<HTMLButtonElement>(
      '[aria-label="Toggle V(VOUT)"]',
    )!
    await act(async () => trace.click())
    expect(
      document.querySelector('path[data-series-id="voltage-graph-vout"]'),
    ).toBeNull()
    await act(async () => trace.click())
    expect(
      document.querySelector('path[data-series-id="voltage-graph-vout"]'),
    ).not.toBeNull()

    await renderSimulationPreview({
      root,
      circuitJson: results.ac as CircuitJson,
    })
    expect(document.querySelectorAll(".simv-plot svg")).toHaveLength(3)
    const acView = document.querySelector<HTMLSelectElement>(
      '[aria-label="AC view"]',
    )!
    await act(async () => {
      acView.value = "phase"
      acView.dispatchEvent(new Event("change", { bubbles: true }))
    })
    expect(document.querySelectorAll(".simv-plot svg")).toHaveLength(1)
    expect(
      document.querySelector('svg[aria-label="Phase versus Frequency"]'),
    ).not.toBeNull()

    await renderSimulationPreview({
      root,
      circuitJson: results.dc as CircuitJson,
    })
    expect(
      document.querySelector('[aria-label="DC operating points"]')?.textContent,
    ).toContain("3.3 V")
    expect(
      document.querySelector('[aria-label="DC operating points"]')?.textContent,
    ).toContain("1.2 A")
    expect(document.querySelector(".simv-plot")).toBeNull()

    await renderSimulationPreview({
      root,
      circuitJson: [
        ...pending,
        {
          type: "simulation_unknown_experiment_error",
          simulation_unknown_experiment_error_id: "failed-transient",
          simulation_experiment_id: "exp-mixed-test",
          error_type: "simulation_unknown_experiment_error",
          message: "Transient analysis did not converge",
        },
      ],
      isRunningCode: true,
    })
    expect(
      document.querySelector('.simv [role="alert"]')?.textContent,
    ).toContain("Transient analysis did not converge")
    expect(document.querySelector('.simv [role="status"]')).toBeNull()
    await renderSimulationPreview({ root, circuitJson: pending })
    expect(
      document.querySelector('.simv [role="status"]')?.textContent,
    ).toContain("No recorded results")
    await renderSimulationPreview({ root, circuitJson: transient })
    expect(document.querySelector('.simv [role="alert"]')).toBeNull()
    expect(document.querySelectorAll(".simv-plot svg")).toHaveLength(2)
    for (const visibilityProps of [
      { showSchematicInSimulation: true },
      { hideSchematicInAnalogSimulation: false },
      {
        showSchematicInSimulation: true,
        hideSchematicInAnalogSimulation: true,
      },
    ]) {
      await renderSimulationPreview({
        root,
        circuitJson: transient,
        ...visibilityProps,
      })
      expect(
        document.querySelector('[data-testid="combined-simulation-viewer"]'),
      ).not.toBeNull()
      expect(document.querySelector(".simv")).toBeNull()
    }
    for (const visibilityProps of [
      {},
      { showSchematicInSimulation: false },
      { hideSchematicInAnalogSimulation: true },
      {
        showSchematicInSimulation: false,
        hideSchematicInAnalogSimulation: false,
      },
    ]) {
      await renderSimulationPreview({
        root,
        circuitJson: transient,
        ...visibilityProps,
      })
      expect(
        document.querySelector('[data-testid="combined-simulation-viewer"]'),
      ).toBeNull()
      expect(document.querySelectorAll(".simv-plot svg")).toHaveLength(2)
    }
    await renderSimulationPreview({ root, circuitJson: null })
    expect(document.querySelector(".simv")).toBeNull()

    // Exercise the actual Cosmos fixtures through RunFrame's saved-file path.
    const { default: BuckConverterFixture } = await import(
      "../../examples/example68-buck-converter-simulation.fixture"
    )
    await act(async () => root.render(<BuckConverterFixture />))
    expect(document.querySelectorAll(".simv-plot svg")).toHaveLength(2)
    expect(document.querySelectorAll(".simv-trace")).toHaveLength(4)
    expect(document.querySelector('.simv [role="alert"]')).toBeNull()

    const { default: RcLowPassFixture } = await import(
      "../../examples/example69-rc-low-pass-simulation.fixture"
    )
    await act(async () => root.render(<RcLowPassFixture />))
    expect(document.querySelectorAll(".simv-plot svg")).toHaveLength(2)
    expect(document.querySelector('[aria-label="AC view"]')).not.toBeNull()
    expect(document.querySelector('.simv [role="alert"]')).toBeNull()

    const { default: DigitalChannelFixture } = await import(
      "../../examples/example70-digital-channel-simulation.fixture"
    )
    await act(async () => root.render(<DigitalChannelFixture />))
    expect(document.querySelectorAll(".simv-plot svg")).toHaveLength(1)
    expect(document.querySelectorAll(".simv-trace")).toHaveLength(2)
    const result = document.querySelector<HTMLSelectElement>(
      '[aria-label="Result"]',
    )!
    await act(async () => {
      result.value = "recorded-receiver-eye"
      result.dispatchEvent(new Event("change", { bubbles: true }))
    })
    expect(
      document.querySelectorAll(".simv-plot svg path[data-series-id]").length,
    ).toBeGreaterThan(40)
    expect(document.querySelector('.simv [role="alert"]')).toBeNull()
  } finally {
    await act(async () => root.unmount())
    dom.window.close()
  }
})
