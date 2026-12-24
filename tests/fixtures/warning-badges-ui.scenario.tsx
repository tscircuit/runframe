import { expect, mock, test } from "bun:test"
import { JSDOM } from "jsdom"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import type { CircuitJson } from "circuit-json"
import type { PreviewContentProps } from "../../lib/components/CircuitJsonPreview/PreviewContentProps"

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
  useSchematicViewerController: () => ({
    controller: {},
    focusSchematicComponent() {},
  }),
}))
mock.module("@tscircuit/assembly-viewer", () => ({
  AssemblyViewer: () => null,
  PinoutViewer: () => null,
}))
mock.module("@tscircuit/drawing-viewer", () => ({
  DrawingViewer: () => null,
}))
mock.module("@tscircuit/pcb-stackup-viewer", () => ({
  PcbStackupViewer: () => null,
}))
mock.module("@tscircuit/system-block-viewer", () => ({
  SystemBlockViewer: () => null,
}))
mock.module("@tscircuit/simulation-charts-viewer", () => ({
  SimulationChartsViewer: () => null,
}))
mock.module("lib/components/PcbViewerWithContainerHeight", () => ({
  PcbViewerWithContainerHeight: () => null,
}))

const renderPreview = async (
  root: Root,
  props: Pick<PreviewContentProps, "circuitJson" | "errorMessage">,
) => {
  const { CircuitJsonPreview } = await import(
    "../../lib/components/CircuitJsonPreview/CircuitJsonPreview"
  )
  await act(async () =>
    root.render(
      <CircuitJsonPreview
        {...props}
        allowSelectingVersion={false}
        showToggleFullScreen={false}
      />,
    ),
  )
}

const openMoreViews = async () => {
  await act(async () => {
    document
      .querySelector('[aria-label="More views"]')!
      .dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      )
  })
}

const closeMoreViews = async () => {
  await act(async () => {
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    )
  })
}

test("surfaces warning indicator dot and count badge for warnings-only and combined error+warning states", async () => {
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
    "EventTarget",
    "Event",
    "CustomEvent",
    "NodeFilter",
    "MouseEvent",
    "KeyboardEvent",
    "MutationObserver",
    "getComputedStyle",
    "requestAnimationFrame",
    "cancelAnimationFrame",
  ]) {
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value: Reflect.get(dom.window, key),
    })
  }
  Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", {
    configurable: true,
    value: true,
  })

  const baseBoard: CircuitJson = [
    {
      type: "pcb_board",
      pcb_board_id: "pcb_board_0",
      center: { x: 0, y: 0 },
      width: 30,
      height: 20,
      material: "fr4",
      num_layers: 2,
      thickness: 1.6,
    },
  ]

  const partFetchWarning = {
    type: "source_part_not_found_warning" as const,
    warning_type: "source_part_not_found_warning" as const,
    source_part_not_found_warning_id: "source_part_not_found_warning_0",
    source_component_id: "source_component_0",
    message:
      'Failed to fetch circuit JSON for <connector#0 name=".J1" /> (standard="usb_c"): EasyEDA API rate limit exceeded while searching for "C456012" (HTTP 403).',
  }

  const orientationWarning = {
    type: "pcb_connector_not_in_accessible_orientation_warning" as const,
    warning_type:
      "pcb_connector_not_in_accessible_orientation_warning" as const,
    pcb_connector_not_in_accessible_orientation_warning_id:
      "pcb_connector_not_in_accessible_orientation_warning_0",
    pcb_component_id: "pcb_component_0",
    facing_direction: "x-" as const,
    recommended_facing_direction: "y-" as const,
    message: "Connector faces x-; expected y-",
  }

  const traceError = {
    type: "pcb_trace_error" as const,
    error_type: "pcb_trace_error" as const,
    pcb_trace_error_id: "pcb_trace_error_0",
    message: "Trace clearance violation",
    pcb_trace_id: "pcb_trace_0",
    source_trace_id: "source_trace_0",
    pcb_component_ids: [],
    pcb_port_ids: [],
  }

  const getMoreViewsDot = () =>
    document.querySelector('[aria-label="More views"] span.rf-rounded-full')

  const getErrorsMenuItem = () =>
    [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (item) => item.querySelector("div")?.textContent === "Errors",
    )

  const root = createRoot(document.getElementById("root")!)
  try {
    // 1. Clean circuit: no dot and no badges
    await renderPreview(root, { circuitJson: baseBoard })
    expect(getMoreViewsDot()).toBeNull()
    await openMoreViews()
    let errorsItem = getErrorsMenuItem()
    expect(errorsItem).toBeDefined()
    expect(errorsItem!.querySelectorAll("span.rf-rounded-full")).toHaveLength(0)
    await closeMoreViews()

    // 2. Warnings only (e.g. part fetch failure): amber dot + amber warning badge
    await renderPreview(root, {
      circuitJson: [...baseBoard, partFetchWarning, orientationWarning],
    })
    const warningDot = getMoreViewsDot()
    expect(warningDot).not.toBeNull()
    expect(warningDot!.className).toContain("rf-bg-amber-500")
    expect(warningDot!.className).not.toContain("rf-bg-red-500")

    await openMoreViews()
    errorsItem = getErrorsMenuItem()
    expect(errorsItem).toBeDefined()
    const warningOnlyBadges = errorsItem!.querySelectorAll(
      "span.rf-rounded-full",
    )
    expect(warningOnlyBadges).toHaveLength(1)
    expect(warningOnlyBadges[0]!.className).toContain("rf-bg-amber-500")
    expect(warningOnlyBadges[0]!.textContent).toBe("2")
    expect(warningOnlyBadges[0]!.getAttribute("aria-label")).toBe("2 warnings")
    await closeMoreViews()

    // 3. Errors + warnings: red dot + red error badge AND amber warning badge
    await renderPreview(root, {
      circuitJson: [
        ...baseBoard,
        traceError,
        partFetchWarning,
        orientationWarning,
      ],
    })
    const errorDot = getMoreViewsDot()
    expect(errorDot).not.toBeNull()
    expect(errorDot!.className).toContain("rf-bg-red-500")

    await openMoreViews()
    errorsItem = getErrorsMenuItem()
    expect(errorsItem).toBeDefined()
    const combinedBadges = errorsItem!.querySelectorAll("span.rf-rounded-full")
    expect(combinedBadges).toHaveLength(2)
    expect(combinedBadges[0]!.className).toContain("rf-bg-red-500")
    expect(combinedBadges[0]!.textContent).toBe("1")
    expect(combinedBadges[0]!.getAttribute("aria-label")).toBe("1 error")
    expect(combinedBadges[1]!.className).toContain("rf-bg-amber-500")
    expect(combinedBadges[1]!.textContent).toBe("2")
    expect(combinedBadges[1]!.getAttribute("aria-label")).toBe("2 warnings")

    // Clicking Errors opens ErrorTabContent displaying both errors and warnings
    await act(async () => errorsItem!.click())
    expect(document.body.textContent).toContain("1 error")
    expect(document.body.textContent).toContain("2 warnings")
    expect(document.body.textContent).toContain(
      "source_part_not_found_warning:",
    )
  } finally {
    await act(async () => root.unmount())
    dom.window.close()
  }
}, 15000)
