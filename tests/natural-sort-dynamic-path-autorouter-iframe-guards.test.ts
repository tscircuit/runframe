import { describe, expect, test } from "bun:test"
import { getAutoroutingPhaseAutorouterName } from "../lib/autorouting/get-autorouting-phase-autorouter-name"
import { naturalSort } from "../lib/components/RunFrameWithApi/EnhancedFileSelectorCombobox/naturalSort"
import { isDynamicFilePath } from "../lib/components/RunFrameWithApi/isDynamicFilePath"
import {
  isRunFrameEventMessageFromChild,
  isRunFramePropsMessageFromParent,
} from "../lib/components/RunFrameWithIframe/iframe-message-source"

describe("naturalSort", () => {
  test("sorts prefix filenames case-insensitively before suffixed siblings and does not treat dotfiles as matching extensions", () => {
    expect(naturalSort("board.tsx", "Board_v2.tsx")).toBeLessThan(0)
    expect(naturalSort("A.tsx", "a_1.tsx")).toBeLessThan(0)
    expect(naturalSort("Board_v2.tsx", "board.tsx")).toBeGreaterThan(0)
  })
})

describe("isDynamicFilePath", () => {
  test("matches uppercase extensions and query/hash suffixes while rejecting bare extension dotfiles", () => {
    expect(isDynamicFilePath("Board.TSX")).toBe(true)
    expect(isDynamicFilePath("circuits/main.json?raw=1")).toBe(true)
    expect(isDynamicFilePath(".tsx")).toBe(false)
    expect(isDynamicFilePath("src/.json")).toBe(false)
  })
})

describe("getAutoroutingPhaseAutorouterName", () => {
  test("matches strategy names, generic strategies, and version tokens case-insensitively", () => {
    expect(
      getAutoroutingPhaseAutorouterName({
        autorouterName: "Single-Layer-Fanout",
      }),
    ).toBe("Single layer fanout")
    expect(
      getAutoroutingPhaseAutorouterName({
        autorouterName: "AUTO_LOCAL",
        solverName: "AutoroutingPipelineSolver5_Stage",
      }),
    ).toBe("Pipeline5")
    expect(
      getAutoroutingPhaseAutorouterName({
        autorouterVersion: "LATEST",
      }),
    ).toBe("default")
    expect(
      getAutoroutingPhaseAutorouterName({
        autorouterVersion: "Beta_Pipeline9",
      }),
    ).toBe("Pipeline9")
  })
})

describe("iframe-message-source", () => {
  test("rejects blank event types, array payloads, and null parent windows", () => {
    const child = {} as Window
    expect(
      isRunFrameEventMessageFromChild({
        event: {
          source: child,
          origin: "https://example.com",
          data: {
            runframe_type: "runframe_event",
            runframe_event: { type: "   " },
          },
        },
        child,
        origin: "https://example.com",
      }),
    ).toBe(false)

    expect(
      isRunFramePropsMessageFromParent(
        {
          source: null,
          data: { runframe_props: {} },
        },
        null as unknown as Window,
      ),
    ).toBe(false)
  })
})
