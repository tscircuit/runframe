import { SavedSimulationFixture } from "./utils/SavedSimulationFixture"

export default () => (
  <SavedSimulationFixture
    captureUrl={
      new URL("./assets/rc-low-pass-simulation.json.gz", import.meta.url).href
    }
    fileName="rc-low-pass.circuit.json"
    description="ngspice capture · 1 kΩ / 100 nF RC low-pass · 1 V AC input, 10 Hz–1 MHz sweep, cutoff ≈ 1.59 kHz."
  />
)
