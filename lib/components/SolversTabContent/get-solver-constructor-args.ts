import type { SolverStartedEvent } from "../CircuitJsonPreview/PreviewContentProps"

export const getSolverConstructorArgs = (
  solverEvent: Pick<
    SolverStartedEvent,
    "solverName" | "solverParams" | "solverConstructorArgs"
  >,
): readonly unknown[] => {
  const constructorArgs = solverEvent.solverConstructorArgs ?? [
    solverEvent.solverParams,
  ]

  if (
    (solverEvent.solverName !== "AutoroutingPipelineSolver7_MultiGraph" &&
      solverEvent.solverName !==
        "AutoroutingPipelineSolver9_PreloadedTraceGraph") ||
    constructorArgs.length !== 1
  ) {
    return constructorArgs
  }

  const [firstArg] = constructorArgs
  if (!firstArg || typeof firstArg !== "object" || !("input" in firstArg)) {
    return constructorArgs
  }

  const { input, options } = firstArg as {
    input: unknown
    options: unknown
  }
  return [input, options]
}
