import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test"
import { JSDOM } from "jsdom"
import { act } from "react"
import { createRoot } from "react-dom/client"
import type { useEventHandler as UseEventHandler } from "../lib/components/RunFrameForCli/useEventHandler"
import type { useRunFrameStore as UseRunFrameStore } from "../lib/components/RunFrameWithApi/store"
import type { RunFrameEvent } from "../lib/components/RunFrameWithApi/types"

const API_BASE_URL = "http://127.0.0.1:3020/api"

let originalFetch: typeof globalThis.fetch
let originalSetTimeout: typeof globalThis.setTimeout
let originalClearTimeout: typeof globalThis.clearTimeout
let originalWindow: typeof globalThis.window
let originalDocument: typeof globalThis.document
let originalActEnv: unknown

type ScheduledCallback = () => void
let scheduledCallbacks: Map<number, ScheduledCallback>
let nextTimerId: number

const flushMicrotasks = async (turns = 12) => {
  for (let i = 0; i < turns; i++) {
    await Promise.resolve()
  }
}

const triggerNextScheduledPoll = async () => {
  const entry = scheduledCallbacks.entries().next().value as
    | [number, ScheduledCallback]
    | undefined
  if (!entry) {
    throw new Error("Expected a scheduled poll timer")
  }
  const [id, fn] = entry
  scheduledCallbacks.delete(id)
  fn()
  await flushMicrotasks()
}

const createJsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

describe("RunFrameWithApi dev-server restart recovery (tscircuit#5368)", () => {
  let useRunFrameStore: typeof UseRunFrameStore
  let useEventHandler: typeof UseEventHandler

  beforeAll(async () => {
    originalWindow = globalThis.window
    originalDocument = globalThis.document
    originalActEnv = (globalThis as any).IS_REACT_ACT_ENVIRONMENT

    const dom = new JSDOM("<!doctype html><html><body></body></html>")
    ;(dom.window as any).TSCIRCUIT_FILESERVER_API_BASE_URL = API_BASE_URL
    ;(globalThis as any).window = dom.window
    ;(globalThis as any).document = dom.window.document
    ;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

    const storeModule = await import("../lib/components/RunFrameWithApi/store")
    const eventHandlerModule = await import(
      "../lib/components/RunFrameForCli/useEventHandler"
    )
    useRunFrameStore = storeModule.useRunFrameStore
    useEventHandler = eventHandlerModule.useEventHandler
  })

  afterAll(() => {
    ;(globalThis as any).window = originalWindow
    ;(globalThis as any).document = originalDocument
    ;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = originalActEnv
  })

  beforeEach(() => {
    originalFetch = globalThis.fetch
    originalSetTimeout = globalThis.setTimeout
    originalClearTimeout = globalThis.clearTimeout

    scheduledCallbacks = new Map()
    nextTimerId = 1

    globalThis.setTimeout = ((fn: TimerHandler) => {
      const id = nextTimerId++
      if (typeof fn === "function") {
        scheduledCallbacks.set(id, fn as ScheduledCallback)
      }
      return id as unknown as ReturnType<typeof setTimeout>
    }) as typeof globalThis.setTimeout

    globalThis.clearTimeout = ((id: ReturnType<typeof setTimeout>) => {
      scheduledCallbacks.delete(id as unknown as number)
    }) as typeof globalThis.clearTimeout

    useRunFrameStore.getState().stopPolling()
    useRunFrameStore.setState({
      fsMap: new Map(),
      lastEventTime: "2026-01-01T00:00:00.000Z",
      isPolling: false,
      error: null,
      circuitJson: null,
      lastManualEditsChangeSentAt: 0,
      recentEvents: [],
      simulateScenarioOrder: undefined,
      currentMainComponentPath: null,
      recentlySavedFiles: [],
    })
  })

  afterEach(() => {
    useRunFrameStore?.getState().stopPolling()
    globalThis.fetch = originalFetch
    globalThis.setTimeout = originalSetTimeout
    globalThis.clearTimeout = originalClearTimeout
  })

  test("clears error and resyncs fsMap after dev-server disconnect and restart", async () => {
    let serverUp = false
    const serverFiles: Record<string, string> = {
      "index.tsx": "export default () => <board name='restarted' />",
    }

    useRunFrameStore.setState({
      fsMap: new Map([
        ["index.tsx", "export default () => <board name='old' />"],
        ["deleted-while-down.tsx", "export default () => <resistor />"],
      ]),
    })

    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input.toString()
      if (!serverUp) {
        throw new Error("ECONNREFUSED")
      }
      if (url.includes("/events/list")) {
        return createJsonResponse({ event_list: [] })
      }
      if (url.includes("/files/list")) {
        return createJsonResponse({
          file_list: Object.keys(serverFiles).map((file_path, i) => ({
            file_id: `f-${i}`,
            file_path,
          })),
        })
      }
      if (url.includes("/files/get")) {
        const parsed = new URL(url, "http://127.0.0.1")
        const filePath = parsed.searchParams.get("file_path") ?? ""
        if (!(filePath in serverFiles)) {
          return createJsonResponse({ error: "not found" }, 404)
        }
        return createJsonResponse({
          file: {
            file_id: filePath,
            file_path: filePath,
            text_content: serverFiles[filePath],
          },
        })
      }
      throw new Error(`Unexpected URL: ${url}`)
    }) as typeof globalThis.fetch

    useRunFrameStore.getState().startPolling()
    await flushMicrotasks()

    expect(useRunFrameStore.getState().error).toBeInstanceOf(Error)
    expect(
      useRunFrameStore.getState().fsMap.has("deleted-while-down.tsx"),
    ).toBe(true)

    serverUp = true
    await triggerNextScheduledPoll()

    expect(useRunFrameStore.getState().error).toBeNull()
    expect(useRunFrameStore.getState().fsMap.get("index.tsx")).toBe(
      "export default () => <board name='restarted' />",
    )
    expect(
      useRunFrameStore.getState().fsMap.has("deleted-while-down.tsx"),
    ).toBe(false)
  })

  test("treats non-OK HTTP responses as disconnect errors and recovers on 200", async () => {
    let status = 503
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input.toString()
      if (status !== 200) {
        return createJsonResponse({ error: "unavailable" }, status)
      }
      if (url.includes("/events/list")) {
        return createJsonResponse({ event_list: [] })
      }
      if (url.includes("/files/list")) {
        return createJsonResponse({ file_list: [] })
      }
      throw new Error(`Unexpected URL: ${url}`)
    }) as typeof globalThis.fetch

    useRunFrameStore.getState().startPolling()
    await flushMicrotasks()

    expect(useRunFrameStore.getState().error).toBeInstanceOf(Error)

    status = 200
    await triggerNextScheduledPoll()

    expect(useRunFrameStore.getState().error).toBeNull()
  })

  test("does not advance lastEventTime or recentEvents if a batch file fetch fails, and retries cleanly", async () => {
    let failGetFile = true
    const batchEvents: RunFrameEvent[] = [
      {
        event_id: "evt-1",
        event_type: "FILE_UPDATED",
        file_path: "a.tsx",
        created_at: "2026-01-01T00:00:01.000Z",
      },
      {
        event_id: "evt-2",
        event_type: "FILE_UPDATED",
        file_path: "b.tsx",
        created_at: "2026-01-01T00:00:02.000Z",
      },
    ]

    const observedSinceParams: Array<string | null> = []

    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input.toString()
      if (url.includes("/events/list")) {
        const parsed = new URL(url, "http://127.0.0.1")
        observedSinceParams.push(parsed.searchParams.get("since"))
        return createJsonResponse({ event_list: batchEvents })
      }
      if (url.includes("/files/list")) {
        return createJsonResponse({
          file_list: [
            { file_id: "1", file_path: "a.tsx" },
            { file_id: "2", file_path: "b.tsx" },
          ],
        })
      }
      if (url.includes("/files/get")) {
        const parsed = new URL(url, "http://127.0.0.1")
        const filePath = parsed.searchParams.get("file_path")
        if (filePath === "b.tsx" && failGetFile) {
          throw new Error("socket hang up")
        }
        return createJsonResponse({
          file: {
            file_id: filePath,
            file_path: filePath,
            text_content: `content:${filePath}`,
          },
        })
      }
      throw new Error(`Unexpected URL: ${url}`)
    }) as typeof globalThis.fetch

    useRunFrameStore.getState().startPolling()
    await flushMicrotasks()

    expect(useRunFrameStore.getState().error).toBeInstanceOf(Error)
    expect(useRunFrameStore.getState().lastEventTime).toBe(
      "2026-01-01T00:00:00.000Z",
    )
    expect(useRunFrameStore.getState().recentEvents).toHaveLength(0)

    failGetFile = false
    await triggerNextScheduledPoll()

    expect(observedSinceParams).toEqual([
      "2026-01-01T00:00:00.000Z",
      "2026-01-01T00:00:00.000Z",
    ])
    expect(useRunFrameStore.getState().error).toBeNull()
    expect(useRunFrameStore.getState().lastEventTime).toBe(
      "2026-01-01T00:00:02.000Z",
    )
    expect(
      useRunFrameStore.getState().recentEvents.map((e) => e.event_id),
    ).toEqual(["evt-1", "evt-2"])
    expect(useRunFrameStore.getState().fsMap.get("a.tsx")).toBe("content:a.tsx")
    expect(useRunFrameStore.getState().fsMap.get("b.tsx")).toBe("content:b.tsx")
  })

  test("retains newest 100 recentEvents and delivers all new events via useEventHandler", async () => {
    const initial100: RunFrameEvent[] = Array.from({ length: 100 }, (_, i) => ({
      event_id: `evt-${i + 1}`,
      event_type: "SNIPPET_SAVED",
      created_at: new Date(1700000000000 + i * 1000).toISOString(),
    }))

    const incomingBatch: RunFrameEvent[] = [
      {
        event_id: "evt-101",
        event_type: "REQUEST_EXPORT",
        exportType: "gerbers",
        created_at: new Date(1700000200000).toISOString(),
      },
      {
        event_id: "evt-102",
        event_type: "EXPORT_CREATED",
        exportFilePath: "out.zip",
        created_at: new Date(1700000201000).toISOString(),
      },
    ]

    let pollCount = 0
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input.toString()
      if (url.includes("/events/list")) {
        pollCount++
        return createJsonResponse({
          event_list: pollCount === 1 ? initial100 : incomingBatch,
        })
      }
      throw new Error(`Unexpected URL: ${url}`)
    }) as typeof globalThis.fetch

    const receivedIds: string[] = []
    const container = document.createElement("div")
    document.body.appendChild(container)
    const root = createRoot(container)

    const Listener = () => {
      useEventHandler((event) => {
        receivedIds.push(event.event_id)
      })
      return null
    }

    try {
      await act(async () => {
        root.render(<Listener />)
      })

      await act(async () => {
        useRunFrameStore.getState().startPolling()
        await flushMicrotasks()
      })

      await act(async () => {
        await triggerNextScheduledPoll()
      })

      const storedIds = useRunFrameStore
        .getState()
        .recentEvents.map((e) => e.event_id)
      expect(storedIds).toHaveLength(100)
      expect(storedIds[0]).toBe("evt-3")
      expect(storedIds[98]).toBe("evt-101")
      expect(storedIds[99]).toBe("evt-102")
      expect(receivedIds.slice(-2)).toEqual(["evt-101", "evt-102"])
      expect(receivedIds).toHaveLength(102)
    } finally {
      await act(async () => {
        root.unmount()
      })
      container.remove()
    }
  })

  test("preserves concurrent local upsertFile writes while polling fetches files", async () => {
    let releaseGetFile: (() => void) | null = null

    useRunFrameStore.setState({
      fsMap: new Map([["existing.tsx", "v1"]]),
    })

    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input.toString()
      if (url.includes("/events/list")) {
        return createJsonResponse({
          event_list: [
            {
              event_id: "evt-1",
              event_type: "FILE_UPDATED",
              file_path: "remote.tsx",
              created_at: "2026-01-01T00:00:05.000Z",
            },
          ],
        })
      }
      if (url.includes("/files/get")) {
        await new Promise<void>((resolve) => {
          releaseGetFile = resolve
        })
        return createJsonResponse({
          file: {
            file_id: "remote",
            file_path: "remote.tsx",
            text_content: "from-remote",
          },
        })
      }
      if (url.includes("/files/upsert")) {
        return createJsonResponse({
          file: {
            file_id: "local",
            file_path: "local-edit.tsx",
            text_content: "from-local",
          },
        })
      }
      throw new Error(`Unexpected URL: ${url}`)
    }) as typeof globalThis.fetch

    useRunFrameStore.getState().startPolling()
    await flushMicrotasks()

    await useRunFrameStore.getState().upsertFile("local-edit.tsx", "from-local")
    expect(useRunFrameStore.getState().fsMap.get("local-edit.tsx")).toBe(
      "from-local",
    )

    releaseGetFile?.()
    await flushMicrotasks()

    expect(useRunFrameStore.getState().fsMap.get("remote.tsx")).toBe(
      "from-remote",
    )
    expect(useRunFrameStore.getState().fsMap.get("local-edit.tsx")).toBe(
      "from-local",
    )
  })

  test("stopPolling clears scheduled timeout and startPolling avoids duplicate loops", async () => {
    let listCalls = 0
    globalThis.fetch = (async () => {
      listCalls++
      return createJsonResponse({ event_list: [] })
    }) as typeof globalThis.fetch

    useRunFrameStore.getState().startPolling()
    useRunFrameStore.getState().startPolling()
    await flushMicrotasks()

    expect(listCalls).toBe(1)
    expect(scheduledCallbacks.size).toBe(1)

    useRunFrameStore.getState().stopPolling()
    expect(scheduledCallbacks.size).toBe(0)
  })
})
