import { RunFrame } from "lib/components/RunFrame/RunFrame"
import capture from "./assets/rc-low-pass-simulation.json"

const fileName = "rc-low-pass.circuit.json"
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
      ngspice capture · 1 kΩ / 100 nF RC low-pass · 1 V AC input, 10 Hz–1 MHz
      sweep, cutoff ≈ 1.59 kHz.
    </p>
  </div>
)
