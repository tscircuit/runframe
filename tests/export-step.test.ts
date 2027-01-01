import { expect, mock, spyOn, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import {
  availableExports,
  exportAndDownload,
} from "../lib/optional-features/exporting/export-and-download"
import * as stepConverterModule from "../lib/optional-features/exporting/get-step-converter"
import { toast } from "../lib/utils/toast"

test("STEP menu export downloads a PCB STEP file using the bundled converter", async () => {
  expect(availableExports).toContainEqual({
    extension: "step",
    name: "STEP",
  })

  const circuitJson = [
    {
      type: "pcb_board",
      pcb_board_id: "board",
      center: { x: 0, y: 0 },
      width: 20,
      height: 10,
      thickness: 1.6,
      num_layers: 2,
      material: "fr4",
    },
  ] as CircuitJson
  const before = structuredClone(circuitJson)
  const originalDocument = globalThis.document
  const originalCreateObjectURL = URL.createObjectURL
  let downloadedBlob: Blob | undefined
  const anchor = {
    download: "",
    href: "",
    style: { display: "" },
    click: mock(() => {}),
  } as unknown as HTMLAnchorElement
  const errorSpy = spyOn(toast, "error").mockImplementation(() => "")

  try {
    globalThis.document = {
      body: { appendChild: () => anchor, removeChild: () => anchor },
      createElement: () => anchor,
    } as unknown as Document
    URL.createObjectURL = (blob) => {
      downloadedBlob = blob as Blob
      return "blob:step-test"
    }

    await exportAndDownload({
      exportName: "STEP",
      projectName: "example/board",
      circuitJson,
    })

    expect(errorSpy).not.toHaveBeenCalled()
    expect(anchor.download).toBe("example_board.step")
    expect(anchor.click).toHaveBeenCalledTimes(1)
    expect(downloadedBlob?.type).toBe("application/step")
    const stepText = await downloadedBlob!.text()
    expect(stepText).toContain("ISO-10303-21;")
    expect(stepText).toContain("MANIFOLD_SOLID_BREP")
    expect(stepText).toContain("'example_board'")
    expect(circuitJson).toEqual(before)

    await exportAndDownload({
      exportName: "STEP",
      projectName: "empty",
      circuitJson: [],
    })
    expect(anchor.click).toHaveBeenCalledTimes(1)
    expect(errorSpy).toHaveBeenCalledTimes(1)

    await exportAndDownload({
      exportName: "STEP",
      projectName: "missing-thickness",
      circuitJson: [
        {
          type: "pcb_board",
          pcb_board_id: "board",
          center: { x: 0, y: 0 },
          width: 20,
          height: 10,
        },
      ] as CircuitJson,
    })
    expect(anchor.click).toHaveBeenCalledTimes(1)
    expect(errorSpy).toHaveBeenCalledTimes(2)
  } finally {
    errorSpy.mockRestore()
    globalThis.document = originalDocument
    URL.createObjectURL = originalCreateObjectURL
  }
})

test("STEP menu export reports a toast error when loading the STEP converter fails", async () => {
  const circuitJson = [
    {
      type: "pcb_board",
      pcb_board_id: "board",
      center: { x: 0, y: 0 },
      width: 20,
      height: 10,
      thickness: 1.6,
      num_layers: 2,
      material: "fr4",
    },
  ] as CircuitJson
  const originalDocument = globalThis.document
  const originalCreateObjectURL = URL.createObjectURL
  const anchor = {
    download: "",
    href: "",
    style: { display: "" },
    click: mock(() => {}),
  } as unknown as HTMLAnchorElement
  const converterSpy = spyOn(
    stepConverterModule,
    "getStepConverter",
  ).mockRejectedValueOnce(new Error("Failed to load STEP converter"))
  const errorSpy = spyOn(toast, "error").mockImplementation(() => "")

  try {
    globalThis.document = {
      body: { appendChild: () => anchor, removeChild: () => anchor },
      createElement: () => anchor,
    } as unknown as Document
    URL.createObjectURL = () => "blob:step-test"

    await exportAndDownload({
      exportName: "STEP",
      projectName: "example/board",
      circuitJson,
    })

    expect(converterSpy).toHaveBeenCalledTimes(1)
    expect(anchor.click).not.toHaveBeenCalled()
    expect(errorSpy).toHaveBeenCalledTimes(1)
    expect(errorSpy).toHaveBeenCalledWith(
      "Failed to convert circuit to STEP format: Failed to load STEP converter",
    )
  } finally {
    converterSpy.mockRestore()
    errorSpy.mockRestore()
    globalThis.document = originalDocument
    URL.createObjectURL = originalCreateObjectURL
  }
})
