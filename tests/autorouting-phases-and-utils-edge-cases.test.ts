import { expect, test } from "bun:test"
import type { SimpleRouteJson, SimplifiedPcbTrace } from "@tscircuit/core"
import { pcb_board } from "circuit-json"
import {
  buildAutoroutingPhaseCircuitJson,
  getAutoroutingPhaseChangedTraceIds,
  getAutoroutingPhaseHighlightGraphics,
  type AutoroutingPhase,
} from "../lib/autorouting"
import { encodeFsMapToUrlHash } from "../lib/utils/encodeFsMapToUrlHash"

const makeSrj = (traces: SimplifiedPcbTrace[] = []): SimpleRouteJson => ({
  layerCount: 4,
  minTraceWidth: 0.2,
  minViaPadDiameter: 0.6,
  minViaHoleDiameter: 0.3,
  bounds: { minX: -5, maxX: 5, minY: -5, maxY: 5 },
  obstacles: [],
  connections: [],
  traces,
})

test("getAutoroutingPhaseChangedTraceIds ignores replacement traces whose route geometry is unchanged", () => {
  const original: SimplifiedPcbTrace = {
    type: "pcb_trace",
    pcb_trace_id: "preloaded_0",
    route: [
      { route_type: "wire", x: -2, y: 0, width: 0.2, layer: "top" },
      { route_type: "wire", x: 2, y: 0, width: 0.2, layer: "top" },
    ],
  }
  const unchangedReplacement: SimplifiedPcbTrace = {
    type: "pcb_trace",
    pcb_trace_id: "pass2_reemitted_0",
    __replaces_pcb_trace_id: "preloaded_0",
    route: structuredClone(original.route),
  }
  const changedReplacement: SimplifiedPcbTrace = {
    type: "pcb_trace",
    pcb_trace_id: "pass2_rerouted_1",
    __replaces_pcb_trace_id: "preloaded_1",
    route: [
      { route_type: "wire", x: -2, y: 3, width: 0.2, layer: "top" },
      { route_type: "wire", x: 2, y: 3, width: 0.2, layer: "top" },
    ],
  }
  const phase: AutoroutingPhase = {
    id: "phase_replace",
    status: "complete",
    startSimpleRouteJson: makeSrj([
      original,
      { ...original, pcb_trace_id: "preloaded_1" },
    ]),
    endSimpleRouteJson: makeSrj([unchangedReplacement, changedReplacement]),
  }

  expect(getAutoroutingPhaseChangedTraceIds(phase)).toEqual([
    "pass2_rerouted_1",
  ])
})

test("jumper segmentation matches wire points on the jumper copper layer instead of unrelated overlapping layers", () => {
  const board = pcb_board.parse({
    type: "pcb_board",
    pcb_board_id: "board",
    width: 10,
    height: 10,
    center: { x: 0, y: 0 },
    num_layers: 2,
  })
  // Route starts on bottom at (-1, 0), runs to (-3, 0), transitions via to top,
  // then reaches the top-layer 0603 jumper from (-1, 0) -> (1, 0) -> (3, 0).
  const multiLayerJumperTrace: SimplifiedPcbTrace = {
    type: "pcb_trace",
    pcb_trace_id: "trace_jumper_multilayer",
    route: [
      { route_type: "wire", x: -1, y: 0, width: 0.2, layer: "bottom" },
      { route_type: "wire", x: -3, y: 0, width: 0.2, layer: "bottom" },
      {
        route_type: "via",
        x: -3,
        y: 0,
        from_layer: "bottom",
        to_layer: "top",
      },
      { route_type: "wire", x: -3, y: 0, width: 0.2, layer: "top" },
      { route_type: "wire", x: -1, y: 0, width: 0.2, layer: "top" },
      { route_type: "wire", x: 1, y: 0, width: 0.2, layer: "top" },
      { route_type: "wire", x: 3, y: 0, width: 0.2, layer: "top" },
      {
        route_type: "jumper",
        start: { x: -1, y: 0 },
        end: { x: 1, y: 0 },
        footprint: "0603",
        layer: "top",
      },
    ],
  }
  const phase: AutoroutingPhase = {
    id: "phase_jumper",
    status: "complete",
    startSimpleRouteJson: makeSrj([]),
    endSimpleRouteJson: makeSrj([multiLayerJumperTrace]),
  }

  const graphics = getAutoroutingPhaseHighlightGraphics(phase)
  // Bottom segment (-1,0)->(-3,0), top segment (-3,0)->(-1,0), and top exit (1,0)->(3,0) must all be preserved!
  expect(graphics.lines).toHaveLength(3)

  const out = buildAutoroutingPhaseCircuitJson([board], phase, "output")
  const vias = out.filter((el) => el.type === "pcb_via")
  expect(vias).toHaveLength(1)
})

test("encodeFsMapToUrlHash formats query string without leading ampersand or empty question mark", () => {
  const withoutType = encodeFsMapToUrlHash({ "index.tsx": "export default 1" })
  expect(withoutType.startsWith("https://tscircuit.com/editor#data:")).toBe(
    true,
  )

  const withType = encodeFsMapToUrlHash(
    { "index.tsx": "export default 1" },
    "board",
  )
  expect(
    withType.startsWith(
      "https://tscircuit.com/editor?snippet_type=board#data:",
    ),
  ).toBe(true)
})
