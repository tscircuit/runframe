import { SavedSimulationFixture } from "./utils/SavedSimulationFixture"

export default () => (
  <SavedSimulationFixture
    captureUrl={
      new URL("./assets/buck-converter-simulation.json.gz", import.meta.url)
        .href
    }
    fileName="buck-converter.circuit.json"
    description="ngspice capture · averaged 12 V → 3.3 V buck · soft start and a 1 A load pulse from 4–6 ms."
  />
)
