import { addSelectorPaths } from "../lib/components/CircuitJsonTableViewer/get-selector-paths"

type ProcessedElement = {
  type: string
  name?: string
  primary_id: string
  other_ids: { [key: string]: string }
}

const legacyAddSelectorPaths = (elements: ProcessedElement[]) => {
  return elements.map((e) => {
    let selector_path = ""

    const getSelectorPath = (e2: ProcessedElement): string => {
      const parent_key = Object.keys(e2.other_ids).find((k) =>
        k.startsWith("source_"),
      )
      if (!parent_key) return `.${e2.name}`
      const parent_type = parent_key.slice(0, -3) // trim "_id"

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

    return {
      ...e,
      selector_path,
    }
  })
}

const buildElements = (units: number): ProcessedElement[] => {
  const elements: ProcessedElement[] = []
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

const fixtures = [500, 700, 1400].map((units) => ({
  units,
  elements: buildElements(units),
}))

const median = (samples: number[]) => {
  const sorted = [...samples].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]!
}

const hash = (value: unknown) =>
  new Bun.CryptoHasher("sha256").update(JSON.stringify(value)).digest("hex")

const results = []
for (const { units, elements } of fixtures) {
  for (let i = 0; i < 2; i++) {
    legacyAddSelectorPaths(elements)
    addSelectorPaths(elements)
  }
  const legacySamples: number[] = []
  const indexedSamples: number[] = []
  let legacyHash = ""
  let indexedHash = ""
  for (let i = 0; i < 7; i++) {
    const legacyStart = performance.now()
    const legacyResult = legacyAddSelectorPaths(elements)
    legacySamples.push(performance.now() - legacyStart)
    legacyHash = hash(legacyResult)

    const indexedStart = performance.now()
    const indexedResult = addSelectorPaths(elements)
    indexedSamples.push(performance.now() - indexedStart)
    indexedHash = hash(indexedResult)
  }
  if (legacyHash !== indexedHash) {
    throw new Error("Selector path output changed")
  }
  results.push({
    units,
    elements: elements.length,
    beforeMs: median(legacySamples),
    afterMs: median(indexedSamples),
    beforeSamplesMs: legacySamples,
    afterSamplesMs: indexedSamples,
    outputSha256: indexedHash,
  })
}

process.stdout.write(
  `${JSON.stringify(
    {
      bun: Bun.version,
      platform: process.platform,
      arch: process.arch,
      results,
    },
    null,
    2,
  )}\n`,
)
