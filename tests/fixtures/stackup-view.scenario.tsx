import { expect, mock, test } from "bun:test"
import { JSDOM } from "jsdom"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { any_circuit_element, type CircuitJson } from "circuit-json"
import type { PreviewContentProps } from "../../lib/components/CircuitJsonPreview/PreviewContentProps"
import {
  multipleBoardStackupCircuitJson,
  sixLayerStackupCircuitJson,
} from "../../examples/assets/pcb-stackup"

mock.module("posthog-js", () => ({
  default: { init() {}, identify() {}, capture() {}, captureException() {} },
}))
mock.module("@tscircuit/3d-viewer", () => ({ CadViewer: () => null }))
mock.module("@tscircuit/pcb-viewer", () => ({
  PCBViewer: () => null,
  usePcbViewerController: () => ({ controller: {}, focusPcbComponent() {} }),
}))
mock.module("@tscircuit/schematic-viewer", () => ({
  SchematicViewer: () => null,
  AnalogSimulationViewer: () => null,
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

test("Stackup integrates the actual viewer and follows preview navigation", async () => {
  for (const element of multipleBoardStackupCircuitJson)
    expect(any_circuit_element.parse(element)).toMatchObject(element)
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
      unobserve() {}
      disconnect() {}
    },
  })
  const root = createRoot(document.getElementById("root")!)
  const { CircuitJsonPreview } = await import(
    "../../lib/components/CircuitJsonPreview/CircuitJsonPreview"
  )
  const requests: string[] = []
  const render = async (props: Partial<PreviewContentProps> = {}) => {
    await act(async () =>
      root.render(
        <CircuitJsonPreview
          circuitJson={sixLayerStackupCircuitJson}
          allowSelectingVersion={false}
          showToggleFullScreen={false}
          onActiveTabChange={(tab) => requests.push(tab)}
          {...props}
        />,
      ),
    )
  }
  const get = (selector: string) => {
    const element = document.querySelector<HTMLElement>(selector)
    if (!element) throw new Error(`Missing element: ${selector}`)
    return element
  }
  const openMoreViews = async () =>
    act(async () => {
      get('[aria-label="More views"]').dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      )
    })
  const selectStackup = async () => {
    await openMoreViews()
    const item = [
      ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ].find((item) => item.textContent === "Stackup")
    expect(item).toBeDefined()
    await act(async () => item!.click())
  }
  const properties = () => get('[aria-label="Stackup properties"]').textContent
  try {
    await render()
    expect(
      document.querySelector('[aria-label="PCB stackup viewport"]'),
    ).toBeNull()
    await selectStackup()
    expect(get('[role="tab"][data-state="active"]').textContent).toBe("Stackup")
    expect(requests.at(-1)).toBe("stackup")
    expect(
      get("svg[data-pcb-board-id]").getAttribute("data-pcb-board-id"),
    ).toBe("six_layer_controller")
    expect(
      document.querySelectorAll("[data-stackup-layer-index]"),
    ).toHaveLength(13)
    expect(document.querySelectorAll("[data-pcb-via-ids]")).toHaveLength(3)
    await act(async () =>
      get('[data-stackup-layer-index="4"]').dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      ),
    )
    expect(properties()).toContain("FR-4")
    expect(properties()).toContain("0.405 mm")
    await act(async () =>
      get('[aria-label="Thickness units"] button:last-child').click(),
    )
    expect(properties()).toContain("15.9449 mil")
    expect(get("svg[data-pcb-board-id]").textContent).toContain("Thk (mil)")

    await render({ circuitJson: multipleBoardStackupCircuitJson })
    const boardSelect = get('select[aria-label="Board"]') as HTMLSelectElement
    await act(async () => {
      boardSelect.value = "two_layer_sensor"
      boardSelect.dispatchEvent(new Event("change", { bubbles: true }))
    })
    expect(
      get("svg[data-pcb-board-id]").getAttribute("data-pcb-board-id"),
    ).toBe("two_layer_sensor")
    expect(
      document.querySelectorAll("[data-stackup-layer-index]"),
    ).toHaveLength(3)
    expect(get("[data-pcb-via-ids]").getAttribute("data-pcb-via-ids")).toBe(
      '["sensor_via"]',
    )
    await render({ circuitJson: [...sixLayerStackupCircuitJson] })
    expect(
      get("svg[data-pcb-board-id]").getAttribute("data-pcb-board-id"),
    ).toBe("six_layer_controller")
    expect(properties()).toContain("Inspect a layer or via")

    await render({ availableTabs: ["pcb", "stackup"], activeTab: "pcb" })
    await selectStackup()
    expect(requests.at(-1)).toBe("stackup")
    expect(get('[role="tab"][data-state="active"]').textContent).toContain(
      "PCB",
    )
    await render({ availableTabs: ["pcb", "stackup"], activeTab: "stackup" })
    expect(
      document.querySelector('[aria-label="PCB stackup viewport"]'),
    ).not.toBeNull()

    await render({ availableTabs: ["pcb"] })
    await openMoreViews()
    expect(
      [...document.querySelectorAll('[role="menuitem"]')].some(
        (item) => item.textContent === "Stackup",
      ),
    ).toBe(false)
    await act(async () =>
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      ),
    )
    await render({ availableTabs: ["stackup"], defaultActiveTab: "stackup" })
    expect(get('[role="tab"][data-state="active"]').textContent).toBe("Stackup")

    await render({ availableTabs: ["stackup"], circuitJson: null })
    expect(document.querySelector("svg[data-pcb-board-id]")).toBeNull()
    expect(document.body.textContent).toContain("Tip:")
    await render({
      availableTabs: ["stackup"],
      circuitJson: sixLayerStackupCircuitJson.filter(
        (element) => element.type === "pcb_board",
      ),
    })
    expect(document.body.textContent).toContain("No physical stackup available")
    const invalid = sixLayerStackupCircuitJson.map((element) =>
      element.type === "pcb_via"
        ? { ...element, layers: ["top", "inner8"] }
        : element,
    ) as CircuitJson
    await render({ availableTabs: ["stackup"], circuitJson: invalid })
    expect(get('[role="alert"]').textContent).toContain(
      "Unable to render stackup",
    )
    await render({
      availableTabs: ["stackup"],
      circuitJson: [...sixLayerStackupCircuitJson],
    })
    expect(document.querySelector('[role="alert"]')).toBeNull()
    expect(
      document.querySelectorAll("[data-stackup-layer-index]"),
    ).toHaveLength(13)
  } finally {
    await act(async () => root.unmount())
    dom.window.close()
  }
}, 15000)
