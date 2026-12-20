import { describe, expect, test } from "bun:test"
import { getAutoroutingPhaseHighlightGraphics } from "lib/autorouting/build-autorouting-phase-circuit-json"
import type { AutoroutingPhase } from "lib/autorouting/types"
import {
  addDirectJlcpcbLookupResult,
  createDirectJlcpcbLookupResult,
} from "lib/components/ImportComponentDialog2/direct-jlcpcb-lookup"
import { parseFilesToTree } from "lib/components/RunFrameWithApi/EnhancedFileSelectorCombobox/parseFilesToTree"
import { getSolverConstructorArgs } from "lib/components/SolversTabContent/get-solver-constructor-args"

describe("getSolverConstructorArgs", () => {
  test("does not crash when wrapped pipeline solver params are undefined or not wrapped", () => {
    expect(
      getSolverConstructorArgs({
        solverName: "AutoroutingPipelineSolver7_MultiGraph",
        solverParams: undefined,
      }),
    ).toEqual([undefined])

    const rawSrj = { connections: [], obstacles: [] }
    expect(
      getSolverConstructorArgs({
        solverName: "AutoroutingPipelineSolver9_PreloadedTraceGraph",
        solverConstructorArgs: [rawSrj],
      }),
    ).toEqual([rawSrj])
  })
})

describe("direct JLCPCB lookup guards", () => {
  test("rejects zero LCSC IDs and deduplicates zero-padded LCSC queries", () => {
    expect(createDirectJlcpcbLookupResult("C0")).toBeNull()
    expect(createDirectJlcpcbLookupResult("C0000")).toBeNull()

    const catalogResult = {
      source: "jlcpcb" as const,
      component: {
        lcscId: 14663,
        manufacturer: "RC0603FR-0710KL",
        partNumber: "C14663",
        description: "10k resistor",
        package: "0603",
        stock: 100,
      },
    }

    expect(addDirectJlcpcbLookupResult("C0014663", [catalogResult])).toEqual([
      catalogResult,
    ])
  })
})

describe("getAutoroutingPhaseHighlightGraphics", () => {
  test("draws the incoming copper segment before a compact through_obstacle point", () => {
    const phase: AutoroutingPhase = {
      id: "phase_1",
      status: "complete",
      endSimpleRouteJson: {
        layerCount: 2,
        minTraceWidth: 0.2,
        bounds: { minX: -5, maxX: 5, minY: -5, maxY: 5 },
        obstacles: [],
        connections: [],
        traces: [
          {
            type: "pcb_trace",
            pcb_trace_id: "t1",
            connection_name: "conn1",
            route: [
              { route_type: "wire", x: -4, y: 0, width: 0.2, layer: "top" },
              {
                route_type: "through_obstacle",
                start: { x: -3, y: 0 },
                end: { x: -2, y: 0 },
                width: 0.2,
                from_layer: "top",
                to_layer: "top",
              },
              { route_type: "wire", x: -1, y: 0, width: 0.2, layer: "top" },
            ],
          },
        ],
      },
    }

    const graphics = getAutoroutingPhaseHighlightGraphics(phase)
    expect(graphics.lines?.map((line) => line.points)).toEqual([
      [
        { x: -4, y: 0 },
        { x: -3, y: 0 },
      ],
      [
        { x: -2, y: 0 },
        { x: -1, y: 0 },
      ],
    ])
  })
})

describe("parseFilesToTree", () => {
  test("ignores empty path segments from duplicate or trailing slashes", () => {
    const tree = parseFilesToTree(["src//board.tsx", "src/", ""])
    expect(tree).toEqual([
      {
        name: "src",
        path: "src",
        type: "folder",
        children: [
          {
            name: "board.tsx",
            path: "src/board.tsx",
            type: "file",
            children: undefined,
          },
        ],
      },
    ])
  })
})
