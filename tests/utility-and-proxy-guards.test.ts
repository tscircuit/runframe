import { describe, expect, test } from "bun:test"
import { getPhaseTimingsFromRenderEvents } from "lib/render-logging/getPhaseTimingsFromRenderEvents"
import { getUiFileFilter, isCircuitJsonFile } from "lib/utils/file-filters"
import { getLatestAutoroutingLogEntry } from "lib/utils/get-latest-autorouting-log-entry"
import { sanitizeFileName } from "lib/utils/sanitizeFileName"

describe("runframe utility and proxy guards", () => {
  test("createEasyEdaProxyFetch works without window, extracts Request.url/method/headers, and strips trailing slash on apiBase", async () => {
    const { createEasyEdaProxyFetch } = await import(
      "lib/optional-features/importing/create-easyeda-proxy-fetch"
    )
    const originalFetch = globalThis.fetch
    let capturedUrl = ""
    let capturedInit: RequestInit | undefined

    globalThis.fetch = (async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      capturedUrl = String(input)
      capturedInit = init
      return new Response("ok", { status: 200 })
    }) as typeof fetch

    try {
      const proxyFetch = createEasyEdaProxyFetch({
        apiBase: "https://api.tscircuit.com/",
      })
      const req = new Request(
        "https://easyeda.com/api/products/C123/components",
        {
          method: "POST",
          headers: { "x-custom": "hello" },
        },
      )
      await proxyFetch(req)

      expect(capturedUrl).toBe("https://api.tscircuit.com/proxy")
      expect(capturedInit?.method).toBe("POST")
      const sentHeaders = capturedInit?.headers as Record<string, string>
      expect(sentHeaders["X-Target-Url"]).toBe(
        "https://easyeda.com/api/products/C123/components",
      )
      expect(sentHeaders["x-custom"]).toBe("hello")
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  test("sanitizeFileName prefixes Windows reserved names with extensions and strips trailing spaces/dots", () => {
    expect(sanitizeFileName("CON.txt")).toBe("_CON.txt")
    expect(sanitizeFileName("nul.json")).toBe("_nul.json")
    expect(sanitizeFileName("COM1.kicad_pcb")).toBe("_COM1.kicad_pcb")
    expect(sanitizeFileName("board   ...")).toBe("board")
    expect(sanitizeFileName("a\x7fb")).toBe("ab")
    expect(sanitizeFileName(`${"a".repeat(199)}.b`)).toBe("a".repeat(199))
  })

  test("file-filters handles Windows paths for circuit.json and case-insensitive TSX/JSX", () => {
    expect(isCircuitJsonFile("dist\\circuit.json")).toBe(true)
    expect(isCircuitJsonFile("nested\\path\\my.circuit.json")).toBe(true)
    const filter = getUiFileFilter()
    expect(filter("Board.TSX")).toBe(true)
    expect(filter("Circuit.JSX")).toBe(true)
  })

  test("getLatestAutoroutingLogEntry breaks same-board-number ties using createdAt", () => {
    const latest = getLatestAutoroutingLogEntry({
      "board#1_pass1": { simpleRouteJson: { pass: 1 }, createdAt: 1000 },
      "board#1_pass2": { simpleRouteJson: { pass: 2 }, createdAt: 2000 },
    })
    expect(latest?.key).toBe("board#1_pass2")
    expect(latest?.value.simpleRouteJson.pass).toBe(2)
  })

  test("getPhaseTimingsFromRenderEvents consumes matched start events so duplicate end events do not double-count", () => {
    const timings = getPhaseTimingsFromRenderEvents([
      {
        type: "renderable:renderLifecycle:PcbTraceRender:start",
        renderId: "r1",
        createdAt: 100,
      },
      {
        type: "renderable:renderLifecycle:PcbTraceRender:end",
        renderId: "r1",
        createdAt: 150,
      },
      {
        type: "renderable:renderLifecycle:PcbTraceRender:end",
        renderId: "r1",
        createdAt: 175,
      },
    ])
    expect(timings.PcbTraceRender).toBe(50)
  })
})
