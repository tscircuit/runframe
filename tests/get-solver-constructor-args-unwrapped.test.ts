import { expect, test } from "bun:test"
import { getSolverConstructorArgs } from "lib/components/SolversTabContent/get-solver-constructor-args"

test("preserves unwrapped single-argument SRJ tuples and nullish params for Pipeline7 and Pipeline9", () => {
  const srj = {
    layerCount: 2,
    minTraceWidth: 0.15,
    obstacles: [],
    connections: [],
    bounds: { minX: -2, maxX: 2, minY: -2, maxY: 2 },
  }
  const singleArgTuple = [srj] as const

  expect(
    getSolverConstructorArgs({
      solverName: "AutoroutingPipelineSolver9_PreloadedTraceGraph",
      solverParams: srj,
      solverConstructorArgs: singleArgTuple,
    }),
  ).toBe(singleArgTuple)

  expect(
    getSolverConstructorArgs({
      solverName: "AutoroutingPipelineSolver7_MultiGraph",
      solverParams: srj,
    }),
  ).toEqual([srj])

  expect(
    getSolverConstructorArgs({
      solverName: "AutoroutingPipelineSolver7_MultiGraph",
      solverParams: undefined,
    }),
  ).toEqual([undefined])
})
