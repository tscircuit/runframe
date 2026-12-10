import { RunFrame } from "lib/components/RunFrame/RunFrame"
import capture from "./assets/buck-converter-simulation.json"

const fileName = "buck-converter.circuit.json"
const fsMap = { [fileName]: JSON.stringify(capture) }

export default () => (
  <div style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
    <div style={{ flex: 1, minHeight: 0 }}>
      <RunFrame
        fsMap={fsMap}
        mainComponentPath={fileName}
        availableTabs={["analog_simulation", "schematic", "circuit_json"]}
        defaultActiveTab="analog_simulation"
        showFileMenu={false}
        showToggleFullScreen={false}
      />
    </div>
    <p
      style={{
        margin: "6px 12px",
        color: "#64748b",
        font: "11px/1.5 system-ui",
      }}
    >
      ngspice capture · averaged 12 V → 3.3 V buck · soft start and a 1 A load
      pulse from 4–6 ms.
    </p>
  </div>
)
