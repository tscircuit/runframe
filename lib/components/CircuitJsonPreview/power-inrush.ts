import type { CircuitJson, SourceNet, SourceComponentBase } from "circuit-json"
import * as checks from "@tscircuit/checks"

export interface ChargingLimitsEdit {
  sourceNetId: string
  name: string
  nominalVoltage?: number
  maxChargingCurrent: number
}

type Rail = SourceNet & {
  nominal_voltage?: number
  max_charging_current?: number
}
type ChargingPath = {
  input_source_net_id?: string
  output_source_net_id?: string
  switch_source_component_id?: string
  setting_source_component_id?: string
  capacitor_source_component_ids: string[]
  capacitance: number
  nominal_voltage?: number
  max_charging_current?: number
  nominal_current_limit?: number
  estimated_charging_current?: number
}
export type Finding = {
  type: "source_power_inrush_warning"
  message: string
  paths: ChargingPath[]
}

// Saved exports can predate the rule. Use the same check for those and for
// previews, and still display saved results with older checks packages.
const engine: typeof checks & {
  checkPowerInrush?: (json: CircuitJson) => Finding[]
} = checks
function runCheck(json: CircuitJson) {
  try {
    return engine.checkPowerInrush?.(json)
  } catch {
    return undefined
  } // An incomplete legacy export must not break the viewer.
}

export function getFindings(json: CircuitJson) {
  const saved = (json as Array<{ type: string }>).filter(
    (e): e is Finding =>
      e.type === "source_power_inrush_warning" &&
      "paths" in e &&
      Array.isArray(e.paths) &&
      e.paths.length > 0 &&
      e.paths.every(
        (p) =>
          p &&
          Array.isArray(p.capacitor_source_component_ids) &&
          p.capacitance > 0,
      ),
  )
  return saved.length ? saved : (runCheck(json) ?? [])
}

export function indexPowerPath(json: CircuitJson) {
  const nets = new Map<string, Rail>()
  const parts = new Map<
    string,
    SourceComponentBase & { capacitance?: number; resistance?: number }
  >()
  for (const e of json) {
    if (e.type === "source_net") nets.set(e.source_net_id, e)
    if (e.type === "source_component") parts.set(e.source_component_id, e)
  }
  const rail = (id?: string) => (id ? nets.get(id) : undefined)
  const part = (id?: string) => (id ? parts.get(id) : undefined)
  const name = (
    e: Rail | SourceComponentBase | undefined,
    fallback: string,
  ) => {
    if (!e?.name || /^(?:source_|subcircuit_|pcb_|schematic_)/i.test(e.name))
      return fallback
    return e.name
  }
  return { rail, part, name }
}

export function previewBudget(
  json: CircuitJson,
  edit: ChargingLimitsEdit,
  finding: Finding,
) {
  const updated = json.map((e) =>
    e.type === "source_net" && e.source_net_id === edit.sourceNetId
      ? {
          ...e,
          nominal_voltage: edit.nominalVoltage,
          max_charging_current: edit.maxChargingCurrent,
        }
      : e,
  )
  return runCheck(updated)?.filter((result) =>
    result.paths.some((a) =>
      finding.paths.some(
        (b) =>
          a.switch_source_component_id === b.switch_source_component_id &&
          a.output_source_net_id === b.output_source_net_id,
      ),
    ),
  )
}

export function netExample(edit: ChargingLimitsEdit) {
  const name = /^[a-zA-Z0-9_+-]+$/.test(edit.name)
    ? JSON.stringify(edit.name)
    : "{" + JSON.stringify(edit.name) + "}"
  const attributes = ["name=" + name]
  if (edit.nominalVoltage !== undefined)
    attributes.push('nominalVoltage="' + edit.nominalVoltage + 'V"')
  attributes.push('maxChargingCurrent="' + edit.maxChargingCurrent + 'A"')
  return "<net " + attributes.join(" ") + " />"
}
