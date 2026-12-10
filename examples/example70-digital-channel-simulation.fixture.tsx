import { SavedSimulationFixture } from "./utils/SavedSimulationFixture"

export default () => (
  <SavedSimulationFixture
    captureUrl={
      new URL("./assets/digital-channel-simulation.json.gz", import.meta.url)
        .href
    }
    fileName="digital-channel.circuit.json"
    description="ngspice capture · 400 Mbps PRBS7 stimulus, 80 mm 50 Ω lossy transmission-line model, 22 Ω driver and 3 pF receiver · modeled channel, not extracted PCB geometry."
  />
)
