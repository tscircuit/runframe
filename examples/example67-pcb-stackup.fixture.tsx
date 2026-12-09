import type { CircuitJson } from "circuit-json"
import { CircuitJsonPreview } from "../lib/components/CircuitJsonPreview/CircuitJsonPreview"
import {
  multipleBoardStackupCircuitJson,
  sixLayerStackupCircuitJson,
} from "./assets/pcb-stackup"

function StackupExample({ circuitJson }: { circuitJson: CircuitJson }) {
  return (
    <div style={{ height: "100vh" }}>
      <CircuitJsonPreview
        circuitJson={circuitJson}
        defaultActiveTab="stackup"
        allowSelectingVersion={false}
      />
    </div>
  )
}

export default {
  SixLayer: () => <StackupExample circuitJson={sixLayerStackupCircuitJson} />,
  MultipleBoards: () => (
    <StackupExample circuitJson={multipleBoardStackupCircuitJson} />
  ),
  MissingStackup: () => (
    <StackupExample
      circuitJson={sixLayerStackupCircuitJson.filter(
        (element) => element.type === "pcb_board",
      )}
    />
  ),
}
