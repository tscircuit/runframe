import { expect, mock, test } from "bun:test"
import type { ManualEditEvent } from "@tscircuit/props"
import { JSDOM } from "jsdom"
import { act } from "react"
import { createRoot } from "react-dom/client"

let capturedOnEditEvent: ((ee: ManualEditEvent) => void) | undefined

mock.module("posthog-js", () => ({
  default: { init() {}, identify() {}, capture() {}, captureException() {} },
}))

mock.module("../../lib/components/RunFrame/RunFrame", () => ({
  RunFrame: (props: { onEditEvent?: (ee: ManualEditEvent) => void }) => {
    capturedOnEditEvent = props.onEditEvent
    return <div data-testid="mock-runframe" />
  },
}))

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
  "Node",
  "Event",
  "CustomEvent",
  "MutationObserver",
  "requestAnimationFrame",
  "cancelAnimationFrame",
]) {
  Object.defineProperty(globalThis, key, {
    value: (dom.window as any)[key],
    configurable: true,
    writable: true,
  })
}
;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

const { RunFrameWithApi, guessManualEditsFilePath } = await import(
  "../../lib/components/RunFrameWithApi/RunFrameWithApi"
)
const { useRunFrameStore } = await import(
  "../../lib/components/RunFrameWithApi/store"
)

const sampleCircuitJson = [
  {
    type: "source_component",
    source_component_id: "src_r1",
    name: "R1",
    ftype: "simple_resistor",
    resistance: 1000,
  },
  {
    type: "pcb_component",
    pcb_component_id: "pcb_r1",
    source_component_id: "src_r1",
    center: { x: 0, y: 0 },
    layer: "top",
    rotation: 0,
    width: 2,
    height: 1,
  },
] as any

const makeMoveEvent = (x: number, y: number): ManualEditEvent =>
  ({
    edit_event_id: `edit_${x}_${y}`,
    edit_event_type: "edit_pcb_component_location",
    pcb_component_id: "pcb_r1",
    original_center: { x: 0, y: 0 },
    new_center: { x, y },
    in_progress: false,
    created_at: Date.now(),
  }) as ManualEditEvent

test("guessManualEditsFilePath ignores unrelated and non-JSON files and supports underscore variants", () => {
  expect(
    guessManualEditsFilePath([
      "index.tsx",
      "package.json",
      "tsconfig.json",
      "tscircuit.config.json",
      "dist/circuit.json",
    ]),
  ).toBeUndefined()

  expect(
    guessManualEditsFilePath([
      "manual-edits.ts",
      "manual-edits.d.ts",
      "manual-edits.json.bak",
      "manual-edits.dir/package.json",
      "package.json",
    ]),
  ).toBeUndefined()

  expect(
    guessManualEditsFilePath([
      "manual-edits.ts",
      "package.json",
      "manual-edits.json",
    ]),
  ).toBe("manual-edits.json")
  expect(
    guessManualEditsFilePath(["package.json", "src/manual-edit.json"]),
  ).toBe("src/manual-edit.json")
  expect(guessManualEditsFilePath(["package.json", "manual_edits.json"])).toBe(
    "manual_edits.json",
  )
  expect(
    guessManualEditsFilePath(["package.json", "src\\manual_edit.json"]),
  ).toBe("src\\manual_edit.json")
  expect(
    guessManualEditsFilePath(["package.json", "board.manual-edits.json"]),
  ).toBe("board.manual-edits.json")
})

test("RunFrameWithApi onEditEvent writes updated placements to manual-edits.json instead of package.json", async () => {
  const upsertPayloads: Array<{ file_path: string; text_content: string }> = []
  const originalFetch = globalThis.fetch
  const serverFiles: Record<string, string> = {
    "index.tsx": "export default () => <board />",
    "package.json": JSON.stringify({ name: "demo-project" }),
  }

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith("/files/list")) {
      return new Response(
        JSON.stringify({
          file_list: Object.keys(serverFiles).map((file_path, i) => ({
            file_id: `f_${i}`,
            file_path,
          })),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )
    }
    if (url.includes("/files/get?")) {
      const parsed = new URL(url, "https://host.example")
      const filePath = parsed.searchParams.get("file_path") ?? ""
      return new Response(
        JSON.stringify({
          file: {
            file_id: filePath,
            file_path: filePath,
            text_content: serverFiles[filePath] ?? "",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )
    }
    if (url.endsWith("/files/upsert") && init?.body) {
      upsertPayloads.push(JSON.parse(String(init.body)))
    }
    return new Response(JSON.stringify({ ok: true, event_list: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })
  }) as typeof fetch

  useRunFrameStore.setState({
    fsMap: new Map(Object.entries(serverFiles)),
    circuitJson: sampleCircuitJson,
    startPolling: () => {},
    stopPolling: () => {},
  })

  const root = createRoot(document.getElementById("root")!)
  try {
    await act(async () => {
      root.render(<RunFrameWithApi />)
    })
    await act(async () => {
      await Promise.resolve()
    })

    expect(capturedOnEditEvent).toBeDefined()

    await act(async () => {
      capturedOnEditEvent!(makeMoveEvent(5, 10))
    })

    expect(upsertPayloads).toHaveLength(1)
    expect(upsertPayloads[0]!.file_path).toBe("manual-edits.json")
    expect(JSON.parse(upsertPayloads[0]!.text_content)).toEqual({
      pcb_placements: [
        {
          selector: "R1",
          center: { x: 5, y: 10 },
          relative_to: "group_center",
        },
      ],
    })

    // Also preserve existing entries when manual_edits.json is present
    upsertPayloads.length = 0
    await act(async () => {
      useRunFrameStore.setState({
        fsMap: new Map([
          ["index.tsx", "export default () => <board />"],
          ["package.json", JSON.stringify({ name: "demo-project" })],
          [
            "manual_edits.json",
            JSON.stringify({
              pcb_placements: [
                {
                  selector: "C1",
                  center: { x: 1, y: 2 },
                  relative_to: "group_center",
                },
              ],
            }),
          ],
        ]),
      })
    })

    await act(async () => {
      capturedOnEditEvent!(makeMoveEvent(7, -3))
    })

    expect(upsertPayloads).toHaveLength(1)
    expect(upsertPayloads[0]!.file_path).toBe("manual_edits.json")
    expect(JSON.parse(upsertPayloads[0]!.text_content)).toEqual({
      pcb_placements: [
        {
          selector: "C1",
          center: { x: 1, y: 2 },
          relative_to: "group_center",
        },
        {
          selector: "R1",
          center: { x: 7, y: -3 },
          relative_to: "group_center",
        },
      ],
    })
  } finally {
    await act(async () => {
      root.unmount()
    })
    globalThis.fetch = originalFetch
  }
})
