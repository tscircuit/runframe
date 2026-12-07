import type { CircuitJson } from "circuit-json"
import { CircuitJsonPreview } from "lib/components/CircuitJsonPreview/CircuitJsonPreview"
import { RunFrame } from "lib/components/RunFrame/RunFrame"
import multiProbeResults from "./assets/multi-probe-simulation.json"
import results from "./assets/simulation-results.json"

const savedResults = (circuitJson: CircuitJson) => (
  <RunFrame
    fsMap={{ "simulation.circuit.json": JSON.stringify(circuitJson) }}
    mainComponentPath="simulation.circuit.json"
    availableTabs={["analog_simulation", "circuit_json"]}
    defaultActiveTab="analog_simulation"
    showFileMenu={false}
    showToggleFullScreen={false}
  />
)

const pendingCircuit = results.transient.filter(
  (element) => element.type === "simulation_experiment",
) as CircuitJson

export default {
  "Transient voltage and current": () =>
    savedResults(results.transient as CircuitJson),
  "Multiple probes": () =>
    savedResults(multiProbeResults.graphs as CircuitJson),
  "Four-probe scope": () =>
    savedResults(multiProbeResults.scope as CircuitJson),
  "Combined schematic and graphs": () => (
    <CircuitJsonPreview
      circuitJson={results.transient as CircuitJson}
      availableTabs={["analog_simulation"]}
      defaultActiveTab="analog_simulation"
      allowSelectingVersion={false}
      showToggleFullScreen={false}
      hideSchematicInAnalogSimulation={false}
    />
  ),
  "AC magnitude and phase": () => savedResults(results.ac as CircuitJson),
  "DC operating point": () => savedResults(results.dc as CircuitJson),
  "Multiple experiments": () =>
    savedResults([
      ...results.transient,
      ...results.ac,
      ...results.dc,
    ] as CircuitJson),
  "Running simulation": () => (
    <CircuitJsonPreview
      circuitJson={pendingCircuit}
      isRunningCode
      availableTabs={["analog_simulation"]}
      defaultActiveTab="analog_simulation"
      allowSelectingVersion={false}
      showToggleFullScreen={false}
    />
  ),
  "Simulation error": () => (
    <CircuitJsonPreview
      circuitJson={[
        ...pendingCircuit,
        {
          type: "simulation_unknown_experiment_error",
          simulation_unknown_experiment_error_id: "preview-error",
          simulation_experiment_id: "exp-mixed-test",
          error_type: "simulation_unknown_experiment_error",
          message:
            "SPICE simulation failed: transient analysis did not converge",
        },
      ]}
      availableTabs={["analog_simulation"]}
      defaultActiveTab="analog_simulation"
      allowSelectingVersion={false}
      showToggleFullScreen={false}
    />
  ),
}
