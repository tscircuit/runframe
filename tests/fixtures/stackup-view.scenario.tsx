import { expect, mock, test } from "bun:test"
import { JSDOM } from "jsdom"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { any_circuit_element, type CircuitJson } from "circuit-json"
import type {
  PreviewContentProps,
  TabId,
} from "../../lib/components/CircuitJsonPreview/PreviewContentProps"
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

interface StackupPreviewTestContext {
  root: Root
  requestedTabs: TabId[]
}

const renderPreview = async (
  previewProps: Partial<PreviewContentProps>,
  { root, requestedTabs }: StackupPreviewTestContext,
) => {
  const { CircuitJsonPreview } = await import(
    "../../lib/components/CircuitJsonPreview/CircuitJsonPreview"
  )
  await act(async () =>
    root.render(
      <CircuitJsonPreview
        circuitJson={sixLayerStackupCircuitJson}
        allowSelectingVersion={false}
        showToggleFullScreen={false}
        onActiveTabChange={(tab) => requestedTabs.push(tab)}
        {...previewProps}
      />,
    ),
  )
}

const getPreviewElement = <T extends Element = HTMLElement>(
  selector: string,
): T => {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error(`Missing element: ${selector}`)
  return element
}

const openMoreViews = async () =>
  act(async () => {
    getPreviewElement('[aria-label="More views"]').dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    )
  })

const selectStackup = async () => {
  await openMoreViews()
  const menuItem = [
    ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
  ].find((menuItem) => menuItem.textContent === "Stackup")
  expect(menuItem).toBeDefined()
  await act(async () => menuItem!.click())
}

const getStackupPropertiesText = () =>
  getPreviewElement('[aria-label="Stackup properties"]').textContent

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
  const requestedTabs: TabId[] = []
  const previewContext: StackupPreviewTestContext = { root, requestedTabs }
  try {
    await renderPreview({}, previewContext)
    expect(
      document.querySelector('[aria-label="PCB stackup viewport"]'),
    ).toBeNull()
    await selectStackup()
    expect(
      getPreviewElement('[role="tab"][data-state="active"]').textContent,
    ).toBe("Stackup")
    expect(requestedTabs.at(-1)).toBe("stackup")
    expect(
      getPreviewElement("svg[data-pcb-board-id]").getAttribute(
        "data-pcb-board-id",
      ),
    ).toBe("six_layer_controller")
    expect(
      document.querySelectorAll("[data-stackup-layer-index]"),
    ).toHaveLength(13)
    expect(document.querySelectorAll("[data-pcb-via-ids]")).toHaveLength(3)
    await act(async () =>
      getPreviewElement('[data-stackup-layer-index="4"]').dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      ),
    )
    expect(getStackupPropertiesText()).toContain("FR-4")
    expect(getStackupPropertiesText()).toContain("0.405 mm")
    await act(async () =>
      getPreviewElement(
        '[aria-label="Thickness units"] button:last-child',
      ).click(),
    )
    expect(getStackupPropertiesText()).toContain("15.9449 mil")
    expect(getPreviewElement("svg[data-pcb-board-id]").textContent).toContain(
      "Thk (mil)",
    )

    await renderPreview(
      { circuitJson: multipleBoardStackupCircuitJson },
      previewContext,
    )
    const boardSelect = getPreviewElement<HTMLSelectElement>(
      'select[aria-label="Board"]',
    )
    await act(async () => {
      boardSelect.value = "two_layer_sensor"
      boardSelect.dispatchEvent(new Event("change", { bubbles: true }))
    })
    expect(
      getPreviewElement("svg[data-pcb-board-id]").getAttribute(
        "data-pcb-board-id",
      ),
    ).toBe("two_layer_sensor")
    expect(
      document.querySelectorAll("[data-stackup-layer-index]"),
    ).toHaveLength(3)
    expect(
      getPreviewElement("[data-pcb-via-ids]").getAttribute("data-pcb-via-ids"),
    ).toBe('["sensor_via"]')
    await renderPreview(
      { circuitJson: [...sixLayerStackupCircuitJson] },
      previewContext,
    )
    expect(
      getPreviewElement("svg[data-pcb-board-id]").getAttribute(
        "data-pcb-board-id",
      ),
    ).toBe("six_layer_controller")
    expect(getStackupPropertiesText()).toContain("Inspect a layer or via")

    await renderPreview(
      { availableTabs: ["pcb", "stackup"], activeTab: "pcb" },
      previewContext,
    )
    await selectStackup()
    expect(requestedTabs.at(-1)).toBe("stackup")
    expect(
      getPreviewElement('[role="tab"][data-state="active"]').textContent,
    ).toContain("PCB")
    await renderPreview(
      { availableTabs: ["pcb", "stackup"], activeTab: "stackup" },
      previewContext,
    )
    expect(
      document.querySelector('[aria-label="PCB stackup viewport"]'),
    ).not.toBeNull()

    await renderPreview({ availableTabs: ["pcb"] }, previewContext)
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
    await renderPreview(
      { availableTabs: ["stackup"], defaultActiveTab: "stackup" },
      previewContext,
    )
    expect(
      getPreviewElement('[role="tab"][data-state="active"]').textContent,
    ).toBe("Stackup")

    await renderPreview(
      { availableTabs: ["stackup"], circuitJson: null },
      previewContext,
    )
    expect(document.querySelector("svg[data-pcb-board-id]")).toBeNull()
    expect(document.body.textContent).toContain("Tip:")
    await renderPreview(
      {
        availableTabs: ["stackup"],
        circuitJson: sixLayerStackupCircuitJson.filter(
          (element) => element.type === "pcb_board",
        ),
      },
      previewContext,
    )
    expect(document.body.textContent).toContain("No physical stackup available")
    const invalidCircuitJson = sixLayerStackupCircuitJson.map<
      CircuitJson[number]
    >((element) =>
      element.type === "pcb_via"
        ? { ...element, layers: ["top", "inner8"] }
        : element,
    )
    await renderPreview(
      { availableTabs: ["stackup"], circuitJson: invalidCircuitJson },
      previewContext,
    )
    expect(getPreviewElement('[role="alert"]').textContent).toContain(
      "Unable to render stackup",
    )
    await renderPreview(
      {
        availableTabs: ["stackup"],
        circuitJson: [...sixLayerStackupCircuitJson],
      },
      previewContext,
    )
    expect(document.querySelector('[role="alert"]')).toBeNull()
    expect(
      document.querySelectorAll("[data-stackup-layer-index]"),
    ).toHaveLength(13)
  } finally {
    await act(async () => root.unmount())
    dom.window.close()
  }
}, 15000)
