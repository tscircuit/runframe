import type { CircuitJson, PcbStackupLayer, PcbVia } from "circuit-json"

// Illustrative physical construction, not a fabrication specification.
const copperLayers = [
  "top",
  "inner1",
  "inner2",
  "inner3",
  "inner4",
  "bottom",
] as const
const layers: PcbStackupLayer[] = [
  { layer_type: "soldermask", thickness: 0.02 },
]
for (const [index, layer] of copperLayers.entries()) {
  if (index > 0) {
    const isCore = index === 2 || index === 4
    layers.push({
      layer_type: "dielectric",
      dielectric_type: isCore ? "core" : "prepreg",
      material_name: "FR-4",
      thickness: isCore ? 0.405 : 0.18,
      relative_permittivity: isCore ? 4.4 : 4.2,
    })
  }
  layers.push({ layer_type: "copper", layer, thickness: 0.035 })
}
layers.push({ layer_type: "soldermask", thickness: 0.02 })

export const sixLayerStackupCircuitJson: CircuitJson = [
  {
    type: "pcb_board",
    pcb_board_id: "six_layer_controller",
    subcircuit_id: "controller",
    width: 42,
    height: 42,
    center: { x: 0, y: 0 },
    num_layers: 6,
    thickness: 1.6,
    material: "fr4",
  },
  {
    type: "pcb_stackup",
    pcb_stackup_id: "controller_stackup",
    pcb_board_id: "six_layer_controller",
    layers,
  },
  ...(
    [
      ["top", "bottom"],
      ["top", "inner1"],
      ["inner1", "inner4"],
    ] as const
  ).map(
    ([from, to], index): PcbVia => ({
      type: "pcb_via",
      pcb_via_id: `controller_via_${index}`,
      subcircuit_id: "controller",
      x: index * 3,
      y: 0,
      hole_diameter: 0.3,
      outer_diameter: 0.6,
      topmost_drill_layer: from,
      bottommost_drill_layer: to,
      layers: [from, to],
    }),
  ),
]

export const multipleBoardStackupCircuitJson: CircuitJson = [
  ...sixLayerStackupCircuitJson,
  {
    type: "pcb_board",
    pcb_board_id: "two_layer_sensor",
    subcircuit_id: "sensor",
    width: 20,
    height: 10,
    center: { x: 50, y: 0 },
    num_layers: 2,
    thickness: 0.8,
    material: "fr4",
  },
  {
    type: "pcb_stackup",
    pcb_stackup_id: "sensor_stackup",
    pcb_board_id: "two_layer_sensor",
    layers: [
      { layer_type: "copper", layer: "top", thickness: 0.035 },
      {
        layer_type: "dielectric",
        dielectric_type: "core",
        material_name: "FR-4",
        thickness: 0.73,
      },
      { layer_type: "copper", layer: "bottom", thickness: 0.035 },
    ],
  },
  {
    type: "pcb_via",
    pcb_via_id: "sensor_via",
    subcircuit_id: "sensor",
    x: 50,
    y: 0,
    hole_diameter: 0.3,
    outer_diameter: 0.6,
    layers: ["top", "bottom"],
  },
]
