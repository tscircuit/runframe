import { describe, expect, test } from "bun:test"
import { filterExtraRunFrameTabs } from "lib/components/CircuitJsonPreview/extra-runframe-tabs"
import { buildRunCompletedPayload } from "lib/components/RunFrame/run-completion"
import { getFilePickerDisplayName } from "lib/components/RunFrameWithApi/EnhancedFileSelectorCombobox/getFilePickerDisplayName"
import { getCircuitJsonElementCounts } from "lib/components/RunFrameWithIframe/get-circuit-json-element-counts"

describe("getCircuitJsonElementCounts prototype safety", () => {
  test("counts element types matching Object.prototype keys as numbers", () => {
    const counts = getCircuitJsonElementCounts([
      { type: "toString" },
      { type: "constructor" },
      { type: "toString" },
    ])

    expect(counts.toString).toBe(2)
    expect(counts.constructor).toBe(1)
  })
})

describe("filterExtraRunFrameTabs path normalization", () => {
  test("matches mainComponentPath with leading/trailing whitespace or leading slashes", () => {
    const tabs = [
      {
        tabName: "Sysconfig",
        iframeUrl: "https://example.com/sysconfig",
        mainComponentPath: " ./src/board.tsx ",
      },
      {
        tabName: "Power",
        iframeUrl: "https://example.com/power",
        mainComponentPath: "/src/board.tsx",
      },
    ]

    const matched = filterExtraRunFrameTabs(tabs, "src/board.tsx")
    expect(matched.map((t) => t.tabName)).toEqual(["Sysconfig", "Power"])
  })
})

describe("getFilePickerDisplayName guards", () => {
  test("handles Windows backslashes and trailing directory slashes", () => {
    expect(getFilePickerDisplayName("src\\circuits\\board.py.tsx")).toBe(
      "board.py",
    )
    expect(getFilePickerDisplayName("src/components/")).toBe("components")
  })
})

describe("buildRunCompletedPayload error_type guard", () => {
  test("does not classify elements with undefined or empty error_type as errors", () => {
    const payload = buildRunCompletedPayload({
      circuitJson: [
        { type: "pcb_board", error_type: undefined } as any,
        { type: "pcb_component", error_type: "" } as any,
      ],
    })

    expect(payload.errors).toBeUndefined()
  })
})
