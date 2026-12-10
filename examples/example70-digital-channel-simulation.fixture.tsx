import { RunFrame } from "lib/components/RunFrame/RunFrame"
import capture from "./assets/digital-channel-simulation.json"

const fileName = "digital-channel.circuit.json"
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
      ngspice capture · 400 Mbps PRBS7 stimulus, 80 mm 50 Ω lossy
      transmission-line model, 22 Ω driver and 3 pF receiver · modeled channel,
      not extracted PCB geometry.
    </p>
  </div>
)
