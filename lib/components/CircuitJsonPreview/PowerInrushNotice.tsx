import { useMemo, useState } from "react"
import type { CircuitJson } from "circuit-json"
import { AlertTriangle } from "lucide-react"
import {
  getFindings,
  indexPowerPath,
  netExample,
  previewBudget,
  type Finding,
  type ChargingLimitsEdit,
} from "./power-inrush"

type Props = {
  circuitJson: CircuitJson
  onFocus?: (ref: { source_component_id: string }) => void
  onApply?: (edit: ChargingLimitsEdit) => void | Promise<void>
}
type PathIndex = ReturnType<typeof indexPowerPath>
const action =
  "rf-shrink-0 rf-font-medium rf-underline rf-underline-offset-2 hover:rf-opacity-75"
const field =
  "rf-block rf-mt-1 rf-rounded rf-border rf-bg-white rf-text-slate-900 rf-px-2 rf-py-1 rf-w-28"
const primary =
  "rf-rounded rf-bg-slate-900 rf-px-3 rf-py-1.5 rf-text-white hover:rf-bg-slate-700 disabled:rf-opacity-50"
const number = (value: number) => Number(value.toPrecision(4))

export function PowerInrushNotice(props: Props) {
  const findings = useMemo(
    () => getFindings(props.circuitJson),
    [props.circuitJson],
  )
  const index = useMemo(
    () => (findings.length ? indexPowerPath(props.circuitJson) : undefined),
    [findings, props.circuitJson],
  )
  if (!index) return null
  return (
    <div className="rf-mx-2 rf-mt-2 rf-max-h-[45%] rf-shrink-0 rf-overflow-y-auto rf-space-y-1 rf-text-xs">
      {findings.map((finding) => (
        <Notice
          key={JSON.stringify(finding.paths)}
          {...props}
          finding={finding}
          index={index}
        />
      ))}
    </div>
  )
}

function Notice({
  finding,
  index,
  onFocus,
  ...props
}: Props & { finding: Finding; index: PathIndex }) {
  const [view, setView] = useState<"path" | "budget">()
  const path = finding.paths[0]
  const from = index.rail(path.input_source_net_id)
  const to = index.rail(path.output_source_net_id)
  const target = to?.max_charging_current !== undefined ? to : (from ?? to)
  return (
    <section
      aria-label="Power inrush"
      className="rf-rounded-md rf-border rf-border-amber-300 rf-bg-amber-50 rf-text-amber-950 rf-px-3 rf-py-2"
    >
      <div className="rf-flex rf-items-center rf-flex-wrap rf-gap-x-3 rf-gap-y-1">
        <span className="rf-inline-flex rf-items-center rf-gap-1 rf-font-semibold">
          <AlertTriangle size={14} />
          Inrush warning
        </span>
        <span className="rf-flex-1 rf-min-w-[12rem] rf-leading-5">
          {finding.message}
        </span>
        {target && index.name(target, "") && (
          <button
            type="button"
            className={action}
            aria-expanded={view === "budget"}
            onClick={() => setView(view === "budget" ? undefined : "budget")}
          >
            {path.max_charging_current !== undefined
              ? "Edit charging limits"
              : "Set charging limits"}
          </button>
        )}
        <button
          type="button"
          className={action}
          aria-expanded={view === "path"}
          onClick={() => setView(view === "path" ? undefined : "path")}
        >
          View path
        </button>
      </div>
      {view === "path" &&
        finding.paths.map((p) => {
          const ids = [
            p.switch_source_component_id,
            p.setting_source_component_id,
            ...p.capacitor_source_component_ids,
          ]
          return (
            <div
              key={p.switch_source_component_id ?? p.output_source_net_id}
              className="rf-mt-2 rf-flex rf-items-center rf-flex-wrap rf-gap-2"
            >
              <strong>
                {index.name(index.rail(p.input_source_net_id), "Input")} →{" "}
                {index.name(index.rail(p.output_source_net_id), "Output")}
              </strong>
              <span>{number(p.capacitance * 1e6)} µF</span>
              {p.estimated_charging_current !== undefined && (
                <span>Estimated {number(p.estimated_charging_current)} A</span>
              )}
              {ids.map((id) => {
                if (!id) return null
                const part = index.part(id)
                const label = index.name(part, "Unnamed part")
                const value = part?.capacitance
                  ? number(part.capacitance * 1e6) + " µF"
                  : part?.resistance
                    ? number(part.resistance) + " Ω"
                    : (part?.display_value ?? part?.manufacturer_part_number)
                return (
                  <button
                    key={id}
                    type="button"
                    title={part?.manufacturer_part_number}
                    disabled={!onFocus}
                    className="rf-rounded rf-border rf-bg-white rf-px-1.5 rf-py-0.5 enabled:hover:rf-underline"
                    onClick={() => onFocus?.({ source_component_id: id })}
                  >
                    {label}
                    {value && " · " + value}
                  </button>
                )
              })}
            </div>
          )
        })}
      {view === "budget" && target && (
        <BudgetForm {...props} finding={finding} target={target} />
      )}
    </section>
  )
}

type Rail = NonNullable<ReturnType<PathIndex["rail"]>>
function BudgetForm({
  target,
  finding,
  circuitJson,
  onApply,
}: Props & { target: Rail; finding: Finding }) {
  const path = finding.paths[0]
  const [edit, setEdit] = useState<ChargingLimitsEdit>()
  const [status, setStatus] = useState("")
  const results = useMemo(
    () => (edit ? previewBudget(circuitJson, edit, finding) : undefined),
    [circuitJson, edit, finding],
  )
  const example = edit && netExample(edit)
  return (
    <div className="rf-mt-3 rf-space-y-2">
      <div>
        <strong>{target.name}</strong> · Assume charging from 0 V. Enter the
        current available after other loads.
      </div>
      <form
        className="rf-flex rf-flex-wrap rf-gap-3 rf-items-end"
        onChange={() => {
          setEdit(undefined)
          setStatus("")
        }}
        onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const nominalVoltage = data.get("nominalVoltage")
            ? Number(data.get("nominalVoltage"))
            : undefined
          const maxChargingCurrent = Number(data.get("maxChargingCurrent"))
          if (
            (nominalVoltage !== undefined &&
              (!Number.isFinite(nominalVoltage) || nominalVoltage <= 0)) ||
            !data.get("maxChargingCurrent") ||
            !Number.isFinite(maxChargingCurrent) ||
            maxChargingCurrent < 0
          ) {
            setStatus(
              "Use positive values. Maximum charging current may be zero.",
            )
            return
          }
          setStatus("")
          setEdit({
            name: target.name,
            sourceNetId: target.source_net_id,
            nominalVoltage,
            maxChargingCurrent,
          })
        }}
      >
        <label>
          Nominal voltage (V)
          <input
            type="number"
            name="nominalVoltage"
            min="0"
            step="any"
            defaultValue={path.nominal_voltage}
            className={field}
          />
        </label>
        <label>
          Max charging current (A)
          <input
            required
            type="number"
            name="maxChargingCurrent"
            min="0"
            step="any"
            defaultValue={path.max_charging_current}
            className={field}
          />
        </label>
        <button type="submit" className={primary}>
          Preview
        </button>
      </form>
      {edit && example && (
        <>
          <div aria-live="polite" className="rf-font-medium">
            {!results
              ? "Preview requires an updated checks package."
              : results.length === 0
                ? "No inrush warning for this path at these settings."
                : results.map((r) => (
                    <p key={JSON.stringify(r.paths)}>Warning · {r.message}</p>
                  ))}
          </div>
          <p>
            Update the existing net declaration or add it if the net is
            implicit.
          </p>
          <div className="rf-flex rf-flex-wrap rf-gap-3 rf-items-center">
            <code className="rf-select-all rf-break-all rf-rounded rf-bg-white rf-px-2 rf-py-1">
              {example}
            </code>
            <button
              type="button"
              className={action}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(example)
                  setStatus("Copied JSX")
                } catch {
                  setStatus("Select and copy the JSX above.")
                }
              }}
            >
              Copy JSX
            </button>
            {onApply && (
              <button
                type="button"
                className={primary}
                disabled={status === "Applying…"}
                onClick={async () => {
                  setStatus("Applying…")
                  try {
                    await onApply(edit)
                    setStatus("Charging limits submitted")
                  } catch {
                    setStatus(
                      "Could not apply charging limits. Copy the JSX to save it manually.",
                    )
                  }
                }}
              >
                Apply to net
              </button>
            )}
          </div>
        </>
      )}
      {status && <p role="status">{status}</p>}
    </div>
  )
}
