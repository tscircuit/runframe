import { afterEach, expect, mock, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { JSDOM } from "jsdom"
import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import type { RunFrameStaticBuildViewerProps } from "../../lib/components/RunFrameStaticBuildViewer/RunFrameStaticBuildViewer"

const first: CircuitJson = []
const second: CircuitJson = []
mock.module("lib/utils/posthog", () => ({ posthog: {} }))
mock.module("lib/runner", () => ({ guessEntrypoint: () => "a.json" }))
mock.module("lib/components/FileMenuLeftHeader", () => ({
  FileMenuLeftHeader: () => null,
}))
mock.module(
  "lib/components/RunFrameStaticBuildViewer/CircuitJsonFileSelectorCombobox",
  () => ({
    CircuitJsonFileSelectorCombobox: () => null,
  }),
)
mock.module("lib/components/CircuitJsonPreview/CircuitJsonPreview", () => ({
  CircuitJsonPreview: ({
    circuitJson,
    centerHeaderContent,
  }: {
    circuitJson: CircuitJson | null
    centerHeaderContent: ReactNode
  }) => (
    <>
      {centerHeaderContent}
      <output>
        {circuitJson === first ? "a" : circuitJson === second ? "b" : "loading"}
      </output>
    </>
  ),
}))

const dom = new JSDOM('<div id="root"></div>', { url: "https://host.example/" })
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  IS_REACT_ACT_ENVIRONMENT: true,
})

let root: Root
afterEach(async () => {
  await act(async () => root.unmount())
})

const mount = async (
  onFetchFile: RunFrameStaticBuildViewerProps["onFetchFile"],
) => {
  const { RunFrameStaticBuildViewer } = await import(
    "../../lib/components/RunFrameStaticBuildViewer/RunFrameStaticBuildViewer"
  )
  window.history.replaceState(null, "", "/#tab=pcb")
  root = createRoot(document.getElementById("root")!)
  const changes: string[] = []
  await act(async () => {
    root.render(
      <RunFrameStaticBuildViewer
        files={["a.json", "b.json"].map((filePath) => ({
          filePath,
          fileStaticAssetUrl: filePath,
        }))}
        initialCircuitPath="a.json"
        showFileMenu={false}
        onFetchFile={onFetchFile}
        onCircuitJsonPathChange={(path) => changes.push(path)}
      />,
    )
  })
  return changes
}

const openGallery = async () => {
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('button[title="Open circuit gallery"]')!
      .click(),
  )
}
const choose = async (name: string) => {
  await act(async () =>
    document
      .querySelector(`img[alt="Preview of ${name}"]`)!
      .closest("button")!
      .click(),
  )
}
const preview = () => document.querySelector("output")?.textContent

test("Retry fetches a failed circuit again without leaving the file", async () => {
  const fetchFile = mock(async () => first)
  fetchFile.mockRejectedValueOnce(new Error("Temporary failure"))
  const changes = await mount(fetchFile)
  const retry = Array.from(document.querySelectorAll("button")).find(
    (button) => button.textContent === "Retry",
  )
  await act(async () => retry!.click())
  expect(fetchFile).toHaveBeenCalledTimes(2)
  expect(preview()).toBe("a")
  expect(changes).toEqual(["a.json"])
})

for (const result of ["success", "failure"]) {
  test(`late ${result} cannot replace another board's preview`, async () => {
    const pending = Promise.withResolvers<CircuitJson>()
    const fetchFile = mock(async ({ filePath }: { filePath: string }) =>
      filePath === "a.json" ? pending.promise : second,
    )
    const changes = await mount(fetchFile)
    await openGallery()
    await choose("b")
    expect(preview()).toBe("b")
    await act(async () => {
      if (result === "success") pending.resolve(first)
      else pending.reject(new Error("Unavailable"))
    })
    expect(preview()).toBe("b")
    expect(window.location.hash).toBe("#tab=pcb&file=b.json")
    expect(changes).toEqual(["b.json"])
    if (result === "success") {
      await openGallery()
      await choose("a")
      expect(preview()).toBe("a")
      expect(fetchFile).toHaveBeenCalledTimes(2)
      expect(changes).toEqual(["b.json", "a.json"])
    }
  })
}

test("a response behind the gallery keeps its URL and waits for selection", async () => {
  const pending = Promise.withResolvers<CircuitJson>()
  const changes = await mount(() => pending.promise)
  await openGallery()
  await act(async () => pending.resolve(first))
  expect(window.location.hash).toBe("#tab=pcb&gallery=true")
  expect(changes).toEqual([])
  await choose("a")
  expect(preview()).toBe("a")
  expect(changes).toEqual(["a.json"])
})

test("returning to a pending request clears the previous preview and reuses the request", async () => {
  const pending = Promise.withResolvers<CircuitJson>()
  const fetchFile = mock(async ({ filePath }: { filePath: string }) =>
    filePath === "a.json" ? pending.promise : second,
  )
  const changes = await mount(fetchFile)
  await openGallery()
  await choose("b")
  await openGallery()
  await choose("a")
  expect(preview()).toBe("loading")
  await act(async () => pending.resolve(first))
  expect(preview()).toBe("a")
  expect(fetchFile).toHaveBeenCalledTimes(2)
  expect(changes).toEqual(["b.json", "a.json"])
})
