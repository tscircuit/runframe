import { createHash } from "node:crypto"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Circuit } from "@tscircuit/core"
import type { CircuitJson } from "circuit-json"
import type { ReactElement } from "react"
import { gzipSync, strToU8 } from "fflate"
import {
  BuckConverterCircuit,
  DigitalChannelCircuit,
  RcLowPassCircuit,
} from "../examples/assets/simulation-showcase-circuits"

/** Execute a saved analysis once; fixture loading never runs SPICE. */
async function capture({
  deck,
  columns,
}: { deck: string; columns: number }): Promise<number[][]> {
  const directory = await mkdtemp(join(tmpdir(), "runframe-showcase-"))
  try {
    await writeFile(join(directory, "circuit.cir"), deck)
    const execution = Bun.spawnSync(
      [process.env.NGSPICE_BINARY ?? "ngspice", "-b", "circuit.cir"],
      { cwd: directory, stdout: "pipe", stderr: "pipe" },
    )
    if (execution.exitCode !== 0)
      throw new Error(
        Buffer.from(execution.stderr).toString() +
          Buffer.from(execution.stdout).toString(),
      )
    const text = await readFile(join(directory, "capture.tsv"), "utf8")
    const rows = text
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map((line) => line.trim().split(/\s+/).map(Number))
    if (
      rows.some(
        (row) =>
          row.length !== columns ||
          row.some((reading) => !Number.isFinite(reading)),
      )
    )
      throw new Error("Invalid ngspice capture")
    if (rows.some((row, index) => index > 0 && row[0] <= rows[index - 1][0]))
      throw new Error("Non-increasing ngspice coordinates")
    console.info(
      `${rows.length} native samples · deck SHA-256 ${createHash("sha256").update(deck).digest("hex")}`,
    )
    return rows
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

async function renderCircuit(element: ReactElement): Promise<CircuitJson> {
  const circuit = new Circuit({ platform: { partsEngineDisabled: true } })
  circuit.add(element)
  await circuit.renderUntilSettled()
  const circuitJson = circuit.getCircuitJson()
  const errors = circuitJson.filter((record) => record.type.endsWith("_error"))
  if (errors.length) throw new Error(JSON.stringify(errors))
  return circuitJson
}

function sourceComponentId({
  circuitJson,
  name,
}: { circuitJson: CircuitJson; name: string }): string {
  const component = circuitJson.find(
    (record) => record.type === "source_component" && record.name === name,
  )
  if (component?.type !== "source_component")
    throw new Error(`Missing source component ${name}`)
  return component.source_component_id
}

function probeId({
  circuitJson,
  name,
}: { circuitJson: CircuitJson; name: string }): string {
  const probe = circuitJson.find(
    (record) =>
      record.type === "simulation_voltage_probe" && record.name === name,
  )
  if (probe?.type !== "simulation_voltage_probe")
    throw new Error(`Missing probe ${name}`)
  return probe.simulation_voltage_probe_id
}

async function save({
  name,
  circuitJson,
}: { name: string; circuitJson: CircuitJson }): Promise<void> {
  await writeFile(
    new URL(`../examples/assets/${name}.json.gz`, import.meta.url),
    gzipSync(strToU8(JSON.stringify(circuitJson)), { mtime: 0 }),
  )
}

const buckDeck = `Averaged 12 V to 3.3 V buck: soft start and 1 A load pulse
VIN vin 0 12
VREF ref 0 PWL(0 0 2m 0.825 8m 0.825)
BSW sw 0 V=V(vin)*min(0.95,max(0,4*V(ref)/V(vin)+0.08*(V(ref)-V(fb))+V(integral)))
BINT 0 integral I=0.0004*(V(ref)-V(fb))
RINT integral 0 1G
CINT integral 0 1u IC=0
L1 sw choke 22u IC=0
RDCR choke vout 0.08
RESR vout cap 0.05
COUT cap 0 220u IC=0
VLOAD vout load 0
RLOAD load 0 3.3
ISTEP load 0 PULSE(0 1 4m 2u 2u 2m 20m)
RFB1 vout fb 30k
RFB2 fb 0 10k
.options method=gear reltol=1e-6
.control
set wr_vecnames
set wr_singlescale
set numdgt=17
tran 2u 8m
wrdata capture.tsv v(vout) v(fb) i(L1) i(VLOAD)
quit
.endc
.end
`

const rcDeck = `1 kOhm / 100 nF RC low-pass, 1 V AC input
VIN input 0 AC 1
R1 input output 1k
C1 output 0 100n
.control
set wr_vecnames
set wr_singlescale
set numdgt=17
ac dec 40 10 1Meg
let input_re = real(v(input))
let input_im = imag(v(input))
let output_re = real(v(output))
let output_im = imag(v(output))
wrdata capture.tsv input_re input_im output_re output_im
quit
.endc
.end
`

/** x^7 + x^6 + 1, with a nonzero seed shared by the deck and channel metadata. */
function channelBits(): string {
  let register = 0x5d
  return Array.from({ length: 64 }, () => {
    const bit = (register >> 6) & 1
    register =
      ((register << 1) | (((register >> 6) ^ (register >> 5)) & 1)) & 0x7f
    return String(bit)
  }).join("")
}

function channelDeck(pattern: string): string {
  const points = ["0 0"]
  for (let index = 0; index < pattern.length; index++) {
    const start = index * 2.5e-9
    if (index > 0) points.push(`${start} ${Number(pattern[index - 1]) * 1.8}`)
    points.push(`${start + 150e-12} ${Number(pattern[index]) * 1.8}`)
  }
  points.push(`160e-9 ${Number(pattern.at(-1)) * 1.8}`)
  return `400 Mbps, 80 mm 50 Ohm lossy channel, 22 Ohm driver and capacitive receiver
VDRV drive 0 PWL(${points.join(" ")})
RS drive tx 22
O1 tx 0 rx 0 PCB_LINE
.model PCB_LINE LTRA(R=8 L=250n G=0 C=100p LEN=0.08)
RLOAD rx 0 1k
CLOAD rx 0 3p
.control
set wr_vecnames
set wr_singlescale
set numdgt=17
tran 10p 160n
wrdata capture.tsv v(tx) v(rx)
quit
.endc
.end
`
}

const buck = await renderCircuit(<BuckConverterCircuit />)
const buckRows = await capture({ deck: buckDeck, columns: 5 })
const buckExperimentId = "buck-startup-load-step"
buck.push({
  type: "simulation_experiment",
  simulation_experiment_id: buckExperimentId,
  name: "Averaged buck: startup and load step",
  experiment_type: "spice_transient_analysis",
})
for (const [index, name] of ["VOUT", "FB"].entries()) {
  buck.push({
    type: "simulation_transient_voltage_graph",
    simulation_transient_voltage_graph_id: `buck-${name}`,
    simulation_experiment_id: buckExperimentId,
    simulation_voltage_probe_id: probeId({ circuitJson: buck, name }),
    name,
    timestamps_ms: buckRows.map((row) => row[0] * 1000),
    voltage_levels: buckRows.map((row) => row[index + 1]),
    start_time_ms: buckRows[0][0] * 1000,
    end_time_ms: 8,
    time_per_step: 0.002,
    color: ["#2563eb", "#0f766e"][index],
  })
}
for (const [index, name] of ["L1", "A_LOAD"].entries()) {
  const id = `buck-current-${name}`
  if (name === "L1")
    buck.push({
      type: "simulation_current_probe",
      simulation_current_probe_id: id,
      source_component_id: sourceComponentId({
        circuitJson: buck,
        name,
      }),
      name,
    })
  buck.push({
    type: "simulation_transient_current_graph",
    simulation_transient_current_graph_id: `buck-${name}`,
    simulation_experiment_id: buckExperimentId,
    source_component_id: sourceComponentId({
      circuitJson: buck,
      name,
    }),
    name,
    timestamps_ms: buckRows.map((row) => row[0] * 1000),
    current_levels: buckRows.map((row) => row[index + 3]),
    start_time_ms: buckRows[0][0] * 1000,
    end_time_ms: 8,
    time_per_step: 0.002,
    color: ["#c2410c", "#7c3aed"][index],
  })
}
await save({ name: "buck-converter-simulation", circuitJson: buck })

const rc = await renderCircuit(<RcLowPassCircuit />)
const acRows = await capture({ deck: rcDeck, columns: 5 })
rc.push({
  type: "simulation_experiment",
  simulation_experiment_id: "rc-low-pass",
  name: "RC low-pass: 1 kΩ / 100 nF",
  experiment_type: "spice_ac_analysis",
  ac_sweep_type: "decade",
  ac_samples_per_interval: 40,
  ac_start_frequency_hz: 10,
  ac_stop_frequency_hz: 1e6,
})
for (const [index, name] of ["VIN", "VOUT"].entries()) {
  rc.push({
    type: "simulation_ac_sweep_voltage_graph",
    simulation_ac_sweep_voltage_graph_id: `rc-${name}`,
    simulation_experiment_id: "rc-low-pass",
    simulation_voltage_probe_id: probeId({ circuitJson: rc, name }),
    name,
    frequencies_hz: acRows.map((row) => row[0]),
    complex_voltages: acRows.map((row) => ({
      re: row[1 + index * 2],
      im: row[2 + index * 2],
    })),
    color: ["#0f766e", "#2563eb"][index],
  })
}
await save({ name: "rc-low-pass-simulation", circuitJson: rc })

const digital = await renderCircuit(<DigitalChannelCircuit />)
const pattern = channelBits()
const channelRows = await capture({ deck: channelDeck(pattern), columns: 3 })
const lineComponentId = sourceComponentId({
  circuitJson: digital,
  name: "LINE",
})
const driver = digital.find(
  (record) =>
    record.type === "source_port" &&
    record.source_component_id === lineComponentId &&
    record.pin_number === 1,
)
const receiver = digital.find(
  (record) =>
    record.type === "source_port" &&
    record.source_component_id === lineComponentId &&
    record.pin_number === 3,
)
if (driver?.type !== "source_port" || receiver?.type !== "source_port")
  throw new Error("Channel ports not rendered")
digital.push({
  type: "simulation_pcb_transient_channel_simulation",
  simulation_pcb_transient_channel_simulation_id: "recorded-link",
  name: "80 mm transmission line",
  bit_rate_bps: 400e6,
  allow_unrouted_traces: true,
})
digital.push({
  type: "simulation_pcb_driver_receiver_channel",
  simulation_pcb_driver_receiver_channel_id: "link-dq0",
  simulation_pcb_transient_channel_simulation_id: "recorded-link",
  name: "DQ0",
  driver: { source_port_id: driver.source_port_id },
  receivers: [{ source_port_id: receiver.source_port_id }],
  bit_rate_bps: 400e6,
  pattern,
  offset_ms: 0,
})
for (const [index, port] of [driver, receiver].entries()) {
  digital.push({
    type: "simulation_signal_waveform_result",
    simulation_signal_waveform_result_id: `link-${index}`,
    simulation_pcb_driver_receiver_channel_id: "link-dq0",
    source_port_id: port.source_port_id,
    timestamps_ms: channelRows.map((row) => row[0] * 1000),
    voltage_levels: channelRows.map((row) => row[index + 1]),
  })
}
digital.push({
  type: "simulation_eye_diagram",
  simulation_eye_diagram_id: "recorded-receiver-eye",
  name: "Receiver eye",
  simulation_pcb_transient_channel_simulation_id: "recorded-link",
  start_time_ms: 10e-6,
  end_time_ms: 155e-6,
})
await save({ name: "digital-channel-simulation", circuitJson: digital })
