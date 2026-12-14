import { expect, test } from "bun:test"
import {
  AltiumPadRecord,
  getAltiumPcbPadGeometry,
  parseAltiumBinaryPcbDoc,
} from "altiumts"
import type { CircuitJson } from "circuit-json"
import JSZip from "jszip"
import { createAltiumProjectZip } from "../lib/optional-features/exporting/formats/export-altium-project"

const normalizeAngle = (angle: number) => ((angle % 360) + 360) % 360

for (const [padAngle, drillAngle] of [
  [45, 45],
  [15, 75],
]) {
  test(`Altium ZIP preserves a 4 × 2 mm plated pad at ${padAngle}° with a ${drillAngle}° slot`, async () => {
    const circuitJson: CircuitJson = [
      {
        type: "pcb_board",
        pcb_board_id: "board",
        center: { x: 0, y: 0 },
        width: 20,
        height: 12,
        thickness: 1.6,
        num_layers: 2,
        material: "fr4",
      },
      {
        type: "pcb_plated_hole",
        pcb_plated_hole_id: "plated_slot",
        shape: "rotated_pill_hole_with_rect_pad",
        hole_shape: "rotated_pill",
        pad_shape: "rect",
        x: 0,
        y: 0,
        hole_width: 3,
        hole_height: 1,
        rect_pad_width: 4,
        rect_pad_height: 2,
        rect_ccw_rotation: padAngle,
        hole_ccw_rotation: drillAngle,
        hole_offset_x: 0,
        hole_offset_y: 0,
        layers: ["top", "bottom"],
      },
    ]
    const blob = await createAltiumProjectZip({
      circuitJson,
      projectName: "plated-slot",
    })
    const zip = await JSZip.loadAsync(await blob.arrayBuffer())
    const bytes = await zip.file("plated-slot.PcbDoc")!.async("uint8array")
    const pcb = parseAltiumBinaryPcbDoc(bytes)
    const [pad] = pcb.getRecordsByKind("Pad")
    if (!(pad instanceof AltiumPadRecord))
      throw new Error("Expected a native plated-slot pad")
    const geometry = getAltiumPcbPadGeometry({ record: pad })
    expect(pad.getAltiumMeasurement("XSIZE")!.toMillimeters()).toBeCloseTo(4, 4)
    expect(pad.getAltiumMeasurement("YSIZE")!.toMillimeters()).toBeCloseTo(2, 4)
    expect(geometry.slotLengthMils * 0.0254).toBeCloseTo(3, 4)
    expect(geometry.holeSizeMils * 0.0254).toBeCloseTo(1, 4)
    expect(geometry.holeShape).toBe("SLOT")
    expect(geometry.ccwRotationDegrees).toBe(padAngle)
    // Altium stores drill orientation relative to the pad's copper rotation.
    expect(
      normalizeAngle(
        geometry.ccwRotationDegrees + geometry.holeCcwRotationDegrees,
      ),
    ).toBe(drillAngle)
  })
}
