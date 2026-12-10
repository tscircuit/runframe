import type { CircuitJson } from "circuit-json"
import { gunzipSync, strFromU8 } from "fflate"
import { RunFrame } from "lib/components/RunFrame/RunFrame"
import { useEffect, useState } from "react"

async function loadSavedCapture({
  captureUrl,
  signal,
}: { captureUrl: string; signal: AbortSignal }): Promise<CircuitJson> {
  const response = await fetch(captureUrl, { signal })
  if (!response.ok)
    throw new Error(`Unable to load capture: HTTP ${response.status}`)
  const bytes = new Uint8Array(await response.arrayBuffer())
  // Vite's Content-Encoding header makes fetch decompress the file already.
  const json =
    bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes
  return JSON.parse(strFromU8(json)) as CircuitJson
}

/** Replay the saved capture through the same RunFrame path used by consumers. */
export function SavedSimulationFixture({
  captureUrl,
  fileName,
  description,
}: {
  captureUrl: string
  fileName: string
  description: string
}) {
  const [circuitJson, setCircuitJson] = useState<CircuitJson>()
  const [error, setError] = useState<string>()
  useEffect(() => {
    const controller = new AbortController()
    setCircuitJson(undefined)
    setError(undefined)
    loadSavedCapture({ captureUrl, signal: controller.signal }).then(
      (capture) => {
        if (!controller.signal.aborted) setCircuitJson(capture)
      },
      (cause) => {
        if (!controller.signal.aborted) setError(String(cause))
      },
    )
    return () => controller.abort()
  }, [captureUrl])
  if (error) return <p role="alert">{error}</p>
  if (!circuitJson) return <p role="status">Loading saved simulation…</p>
  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <div style={{ flex: 1, minHeight: 0 }}>
        <RunFrame
          fsMap={{ [fileName]: JSON.stringify(circuitJson) }}
          mainComponentPath={fileName}
          availableTabs={["analog_simulation", "schematic", "circuit_json"]}
          defaultActiveTab="analog_simulation"
          showFileMenu={false}
          showToggleFullScreen={false}
        />
      </div>
      <p
        style={{
          margin: "6px 12px",
          color: "#64748b",
          font: "11px/1.5 system-ui",
        }}
      >
        {description}
      </p>
    </div>
  )
}
