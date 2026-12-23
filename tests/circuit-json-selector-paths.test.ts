import { expect, test } from "bun:test"
import {
  type SelectorPathElement,
  addSelectorPaths,
} from "lib/components/CircuitJsonTableViewer/get-selector-paths"

const legacyAddSelectorPaths = (elements: SelectorPathElement[]) =>
  elements.map((e) => {
    let selector_path = ""

    const getSelectorPath = (e2: SelectorPathElement): string => {
      const parent_key = Object.keys(e2.other_ids).find((k) =>
        k.startsWith("source_"),
      )
      if (!parent_key) return `.${e2.name}`
      const parent_type = parent_key.slice(0, -3)

      const parent = elements.find(
        (p) =>
          p.type === parent_type && p.primary_id === e2.other_ids[parent_key],
      )

      if (!parent) return `??? > .${e2.name}`

      if (!("name" in parent)) return `#${parent.primary_id} > .${e2.name}`

      return `${getSelectorPath(parent)} > .${e2.name}`
    }

    if ("name" in e) {
      selector_path = getSelectorPath(e)
    }

    return { ...e, selector_path }
  })

const buildCircuitElements = (units: number): SelectorPathElement[] => {
  const elements: SelectorPathElement[] = []
  for (let i = 0; i < units; i++) {
    elements.push({
      type: "source_component",
      name: `R${i + 1}`,
      primary_id: `source_component_${i}`,
      other_ids: {},
    })
    elements.push({
      type: "pcb_component",
      name: `PCB_R${i + 1}`,
      primary_id: `pcb_component_${i}`,
      other_ids: { source_component_id: `source_component_${i}` },
    })
    elements.push({
      type: "cad_component",
      primary_id: `cad_component_${i}`,
      other_ids: { pcb_component_id: `pcb_component_${i}` },
    })
  }
  return elements
}

test("matches legacy selector paths on a large circuit", () => {
  const elements = buildCircuitElements(300)
  expect(addSelectorPaths(elements)).toEqual(legacyAddSelectorPaths(elements))
})

test("handles missing parents, unnamed parents, duplicate ids, and deep chains", () => {
  const elements: SelectorPathElement[] = [
    {
      type: "source_component",
      name: "R1",
      primary_id: "source_component_1",
      other_ids: {},
    },
    {
      type: "source_component",
      name: "R1 duplicate",
      primary_id: "source_component_1",
      other_ids: {},
    },
    {
      type: "pcb_component",
      name: "PCB1",
      primary_id: "pcb_component_1",
      other_ids: { source_component_id: "source_component_1" },
    },
    {
      type: "pcb_component",
      name: "Orphan",
      primary_id: "pcb_component_2",
      other_ids: { source_component_id: "source_component_missing" },
    },
    {
      type: "source_component",
      primary_id: "source_component_3",
      other_ids: {},
    },
    {
      type: "schematic_component",
      name: "Unnamed parent child",
      primary_id: "schematic_component_1",
      other_ids: { source_component_id: "source_component_3" },
    },
    {
      type: "schematic_component",
      name: "Deep child",
      primary_id: "schematic_component_2",
      other_ids: { source_component_id: "source_component_3" },
    },
    {
      type: "pcb_smtpad",
      primary_id: "pcb_smtpad_1",
      other_ids: { pcb_component_id: "pcb_component_1" },
    },
    {
      type: "source_port",
      name: "Port",
      primary_id: "source_port_1",
      other_ids: {
        pcb_component_id: "pcb_component_1",
        source_component_id: "source_component_1",
      },
    },
  ]

  const actual = addSelectorPaths(elements)
  expect(actual).toEqual(legacyAddSelectorPaths(elements))
  expect(actual.map((element) => element.selector_path)).toEqual([
    ".R1",
    ".R1 duplicate",
    ".R1 > .PCB1",
    "??? > .Orphan",
    "",
    "#source_component_3 > .Unnamed parent child",
    "#source_component_3 > .Deep child",
    "",
    ".R1 > .Port",
  ])
})

test("does not mutate the input elements", () => {
  const elements = buildCircuitElements(2)
  const before = JSON.stringify(elements)
  addSelectorPaths(elements)
  expect(JSON.stringify(elements)).toBe(before)
})
