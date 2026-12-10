/** Source circuits for the saved ngspice showcase recordings. */
export function BuckConverterCircuit() {
  return (
    <board
      width="32mm"
      height="22mm"
      routingDisabled
      schTraceAutoLabelEnabled={false}
    >
      <net name="GND" />
      <net name="VOUT" />
      <net name="FB" />
      <net name="LOAD" />
      <voltagesource
        name="VIN"
        schRotation={270}
        voltage="12V"
        schX={-5}
        schY={1}
        connections={{ pin1: ".U_AVG > .VIN", pin2: "net.GND" }}
      />
      <voltagesource
        name="VREF"
        schRotation={270}
        voltage="0.825V"
        schX={-3}
        schY={-2}
        connections={{ pin1: ".U_AVG > .REF", pin2: "net.GND" }}
      />
      <chip
        name="U_AVG"
        footprint="pinrow5"
        schWidth={2.5}
        schHeight={2.5}
        pinLabels={{
          pin1: "VIN",
          pin2: "SW",
          pin3: "FB",
          pin4: "GND",
          pin5: "REF",
        }}
        schPinArrangement={{
          leftSide: [1, 5],
          rightSide: [2, 3],
          bottomSide: [4],
        }}
        connections={{ GND: "net.GND", FB: "net.FB" }}
      />
      <inductor
        name="L1"
        inductance="22uH"
        footprint="0603"
        schX={3}
        schY={1}
        connections={{ pin1: ".U_AVG > .SW", pin2: ".RDCR > .pin1" }}
      />
      <resistor
        name="RDCR"
        resistance="0.08"
        footprint="0603"
        schX={5}
        schY={1}
        connections={{ pin2: "net.VOUT" }}
      />
      <resistor
        name="RESR"
        resistance="0.05"
        footprint="0603"
        schX={7}
        schY={0}
        schRotation={270}
        connections={{ pin1: "net.VOUT", pin2: ".COUT > .pin1" }}
      />
      <capacitor
        name="COUT"
        capacitance="220uF"
        footprint="0603"
        schX={7}
        schY={-2}
        schRotation={270}
        connections={{ pin2: "net.GND" }}
      />
      <ammeter
        name="A_LOAD"
        schX={10}
        schY={1}
        connections={{ pin1: "net.VOUT", pin2: "net.LOAD" }}
      />
      <resistor
        name="RLOAD"
        resistance="3.3"
        footprint="0603"
        schX={12}
        schY={0}
        schRotation={270}
        connections={{ pin1: "net.LOAD", pin2: "net.GND" }}
      />
      <currentsource
        name="I_STEP"
        schRotation={270}
        current="1A"
        schX={15}
        schY={0}
        connections={{ pin1: "net.LOAD", pin2: "net.GND" }}
      />
      <resistor
        name="RFB1"
        resistance="30k"
        footprint="0603"
        schX={4}
        schY={-3}
        connections={{ pin1: "net.VOUT", pin2: "net.FB" }}
      />
      <resistor
        name="RFB2"
        resistance="10k"
        footprint="0603"
        schX={1}
        schY={-3}
        connections={{ pin1: "net.FB", pin2: "net.GND" }}
      />
      <voltageprobe name="VOUT" connectsTo=".RESR > .pin1" />
      <voltageprobe name="FB" connectsTo=".RFB2 > .pin1" />
    </board>
  )
}

export function RcLowPassCircuit() {
  return (
    <board
      width="20mm"
      height="12mm"
      routingDisabled
      schTraceAutoLabelEnabled={false}
    >
      <net name="GND" />
      <voltagesource
        name="V1"
        schRotation={270}
        voltage="0V"
        acMagnitude="1V"
        schX={-3}
        connections={{ pin1: ".R1 > .pin1", pin2: "net.GND" }}
      />
      <resistor
        name="R1"
        resistance="1k"
        footprint="0603"
        schX={0}
        schY={1}
        connections={{ pin2: ".C1 > .pin1" }}
      />
      <capacitor
        name="C1"
        capacitance="100nF"
        footprint="0603"
        schX={3}
        schRotation={270}
        connections={{ pin2: "net.GND" }}
      />
      <voltageprobe name="VIN" connectsTo=".R1 > .pin1" />
      <voltageprobe name="VOUT" connectsTo=".C1 > .pin1" />
    </board>
  )
}

export function DigitalChannelCircuit() {
  return (
    <board
      width="30mm"
      height="12mm"
      routingDisabled
      schTraceAutoLabelEnabled={false}
    >
      <net name="GND" />
      <voltagesource
        name="VDRV"
        schRotation={270}
        voltage="1.8V"
        schX={-5}
        connections={{ pin1: ".RS > .pin1", pin2: "net.GND" }}
      />
      <resistor
        name="RS"
        resistance="22"
        footprint="0603"
        schX={-2}
        schY={1}
        connections={{ pin2: ".LINE > .TX" }}
      />
      <chip
        name="LINE"
        footprint="pinrow4"
        schWidth={2.5}
        schHeight={2}
        pinLabels={{ pin1: "TX", pin2: "GND1", pin3: "RX", pin4: "GND2" }}
        schPinArrangement={{ leftSide: [1, 2], rightSide: [3, 4] }}
        connections={{ GND1: "net.GND", GND2: "net.GND" }}
      />
      <capacitor
        name="CLOAD"
        capacitance="3pF"
        footprint="0603"
        schX={3}
        schRotation={270}
        connections={{ pin1: ".LINE > .RX", pin2: "net.GND" }}
      />
      <resistor
        name="RLOAD"
        resistance="1k"
        footprint="0603"
        schX={6}
        schRotation={270}
        connections={{ pin1: ".LINE > .RX", pin2: "net.GND" }}
      />
    </board>
  )
}
