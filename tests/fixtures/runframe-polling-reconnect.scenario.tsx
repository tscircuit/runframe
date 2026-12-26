import { afterEach, beforeEach, expect, test } from "bun:test"
import { JSDOM } from "jsdom"
import { act } from "react"
import { createRoot } from "react-dom/client"

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost:3020",
})
;(globalThis as any).window = dom.window
;(globalThis as any).document = dom.window.document
;(globalThis as any).navigator = dom.window.navigator
;(globalThis as any).HTMLElement = dom.window.HTMLElement
;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
;(globalThis as any).window.TSCIRCUIT_FILESERVER_API_BASE_URL =
  "http://runframe.test/api"

const { useRunFrameStore } = await import(
  "../../lib/components/RunFrameWithApi/store"
)
const { useEventHandler } = await import(
  "../../lib/components/RunFrameForCli/useEventHandler"
)

const originalFetch = globalThis.fetch
const originalSetTimeout = globalThis.setTimeout
const originalClearTimeout = globalThis.clearTimeout

interface ScheduledPoll {
  id: number
  fn: () => void
  cleared: boolean
}

let scheduledPolls: ScheduledPoll[] = []
let nextTimerId = 10000

const installPollTimerHarness = () => {
  scheduledPolls = []
  nextTimerId = 10000
  globalThis.setTimeout = ((
    fn: (...args: any[]) => void,
    delay?: number,
    ...args: any[]
  ) => {
    if (delay === 1000) {
      const id = nextTimerId++
      scheduledPolls.push({
        id,
        fn: () => fn(...args),
        cleared: false,
      })
      return id as unknown as ReturnType<typeof setTimeout>
    }
    return originalSetTimeout(fn, delay, ...args)
  }) as typeof setTimeout

  globalThis.clearTimeout = ((id: ReturnType<typeof setTimeout>) => {
    const numId = Number(id)
    const entry = scheduledPolls.find((p) => p.id === numId)
    if (entry) {
      entry.cleared = true
      return
    }
    originalClearTimeout(id)
  }) as typeof clearTimeout
}

const waitForPollComplete = async () => {
  for (let i = 0; i < 100; i++) {
    if (scheduledPolls.some((p) => !p.cleared)) {
      await Promise.resolve()
      return
    }
    await new Promise<void>((resolve) => originalSetTimeout(resolve, 1))
  }
  throw new Error("Timed out waiting for poll cycle to schedule next tick")
}

const runNextPollTick = async () => {
  const active = scheduledPolls.filter((p) => !p.cleared)
  scheduledPolls = []
  for (const timer of active) {
    timer.fn()
  }
  await waitForPollComplete()
}

const makeJsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

const resetStore = () => {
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
}

beforeEach(() => {
  installPollTimerHarness()
  resetStore()
})

afterEach(() => {
  useRunFrameStore.getState().stopPolling()
  globalThis.fetch = originalFetch
  globalThis.setTimeout = originalSetTimeout
  globalThis.clearTimeout = originalClearTimeout
})

test("clears stale error when dev server reconnects even with empty event batches", async () => {
  let serverUp = false
  let serverStatus = 200

  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(typeof input === "string" ? input : input.toString())
    if (!serverUp) {
      throw new TypeError("fetch failed: ECONNREFUSED")
    }
    if (serverStatus !== 200) {
      return makeJsonResponse({ error: "Service unavailable" }, serverStatus)
    }
    if (url.pathname === "/api/events/list") {
      return makeJsonResponse({ event_list: [] })
    }
    if (url.pathname === "/api/files/list") {
      return makeJsonResponse({
        file_list: [{ file_id: "1", file_path: "index.tsx" }],
      })
    }
    if (url.pathname === "/api/files/get") {
      return makeJsonResponse({
        file: {
          file_id: "1",
          file_path: "index.tsx",
          text_content: "export default () => <board />",
        },
      })
    }
    throw new Error(`Unexpected URL: ${url.toString()}`)
  }) as typeof fetch

  useRunFrameStore.getState().startPolling()
  await waitForPollComplete()

  // Dev server down -> error is set
  expect(useRunFrameStore.getState().error).not.toBeNull()

  // Dev server returns 503 during startup -> still in error state
  serverUp = true
  serverStatus = 503
  await runNextPollTick()
  expect(useRunFrameStore.getState().error).not.toBeNull()

  // Dev server finishes restarting and responds 200 with empty events -> error clears
  serverStatus = 200
  await runNextPollTick()
  expect(useRunFrameStore.getState().error).toBeNull()
})

test("resyncs fsMap on reconnect so files deleted or modified while down are updated", async () => {
  let serverUp = false
  const serverFiles = new Map<string, string>([
    ["index.tsx", "export default () => <board width='20mm' />"],
  ])

  useRunFrameStore.setState({
    fsMap: new Map([
      ["index.tsx", "export default () => <board width='10mm' />"],
      ["deleted-offline.tsx", "stale content"],
    ]),
  })

  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(typeof input === "string" ? input : input.toString())
    if (!serverUp) {
      throw new TypeError("fetch failed: ECONNREFUSED")
    }
    if (url.pathname === "/api/events/list") {
      return makeJsonResponse({ event_list: [] })
    }
    if (url.pathname === "/api/files/list") {
      return makeJsonResponse({
        file_list: Array.from(serverFiles.keys()).map((file_path, i) => ({
          file_id: String(i + 1),
          file_path,
        })),
      })
    }
    if (url.pathname === "/api/files/get") {
      const filePath = url.searchParams.get("file_path")!
      const content = serverFiles.get(filePath)
      return makeJsonResponse({
        file:
          content !== undefined
            ? { file_id: "1", file_path: filePath, text_content: content }
            : null,
      })
    }
    throw new Error(`Unexpected URL: ${url.toString()}`)
  }) as typeof fetch

  useRunFrameStore.getState().startPolling()
  await waitForPollComplete()
  expect(useRunFrameStore.getState().error).not.toBeNull()

  serverUp = true
  await runNextPollTick()

  const state = useRunFrameStore.getState()
  expect(state.error).toBeNull()
  expect(state.fsMap.get("index.tsx")).toBe(
    "export default () => <board width='20mm' />",
  )
  expect(state.fsMap.has("deleted-offline.tsx")).toBe(false)
})

test("does not advance lastEventTime when a file fetch fails mid-batch and retries on next poll", async () => {
  let failSecondFile = true
  const seenSinceParams: Array<string | null> = []

  const batchEvents = [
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

  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(typeof input === "string" ? input : input.toString())
    if (url.pathname === "/api/events/list") {
      const since = url.searchParams.get("since")
      seenSinceParams.push(since)
      const list = batchEvents.filter((e) => !since || e.created_at > since)
      return makeJsonResponse({ event_list: list })
    }
    if (url.pathname === "/api/files/list") {
      return makeJsonResponse({
        file_list: [
          { file_id: "1", file_path: "a.tsx" },
          { file_id: "2", file_path: "b.tsx" },
        ],
      })
    }
    if (url.pathname === "/api/files/get") {
      const filePath = url.searchParams.get("file_path")!
      if (filePath === "b.tsx" && failSecondFile) {
        throw new TypeError("connection reset mid-batch")
      }
      return makeJsonResponse({
        file: {
          file_id: filePath,
          file_path: filePath,
          text_content: `content:${filePath}`,
        },
      })
    }
    throw new Error(`Unexpected URL: ${url.toString()}`)
  }) as typeof fetch

  useRunFrameStore.getState().startPolling()
  await waitForPollComplete()

  // Mid-batch failure must NOT advance lastEventTime or drop the batch
  expect(useRunFrameStore.getState().error).not.toBeNull()
  expect(useRunFrameStore.getState().lastEventTime).toBe(
    "2026-01-01T00:00:00.000Z",
  )

  failSecondFile = false
  await runNextPollTick()

  const state = useRunFrameStore.getState()
  expect(state.error).toBeNull()
  expect(seenSinceParams).toEqual([
    "2026-01-01T00:00:00.000Z",
    "2026-01-01T00:00:00.000Z",
  ])
  expect(state.lastEventTime).toBe("2026-01-01T00:00:02.000Z")
  expect(state.fsMap.get("a.tsx")).toBe("content:a.tsx")
  expect(state.fsMap.get("b.tsx")).toBe("content:b.tsx")
})

test("handles null or 404 file responses for FILE_UPDATED without breaking polling", async () => {
  useRunFrameStore.setState({
    fsMap: new Map([
      ["vanished-null.tsx", "old"],
      ["vanished-404.tsx", "old"],
    ]),
  })

  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(typeof input === "string" ? input : input.toString())
    if (url.pathname === "/api/events/list") {
      return makeJsonResponse({
        event_list: [
          {
            event_id: "evt-null",
            event_type: "FILE_UPDATED",
            file_path: "vanished-null.tsx",
            created_at: "2026-01-01T00:00:05.000Z",
          },
          {
            event_id: "evt-404",
            event_type: "FILE_UPDATED",
            file_path: "vanished-404.tsx",
            created_at: "2026-01-01T00:00:06.000Z",
          },
        ],
      })
    }
    if (url.pathname === "/api/files/get") {
      const filePath = url.searchParams.get("file_path")
      if (filePath === "vanished-null.tsx") {
        return makeJsonResponse({ file: null })
      }
      return makeJsonResponse({ error: "Not found" }, 404)
    }
    throw new Error(`Unexpected URL: ${url.toString()}`)
  }) as typeof fetch

  useRunFrameStore.getState().startPolling()
  await waitForPollComplete()

  const state = useRunFrameStore.getState()
  expect(state.error).toBeNull()
  expect(state.lastEventTime).toBe("2026-01-01T00:00:06.000Z")
  expect(state.fsMap.has("vanished-null.tsx")).toBe(false)
  expect(state.fsMap.has("vanished-404.tsx")).toBe(false)
})

test("retains the newest 100 recentEvents in newest-first order and delivers all events to useEventHandler", async () => {
  let pollCall = 0

  const makeEvents = (start: number, count: number) =>
    Array.from({ length: count }, (_, idx) => {
      const n = start + idx
      return {
        event_id: `evt-${n}`,
        event_type: "SNIPPET_SAVED" as const,
        created_at: new Date(
          Date.parse("2026-01-01T00:00:00.000Z") + n * 1000,
        ).toISOString(),
      }
    })

  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(typeof input === "string" ? input : input.toString())
    if (url.pathname === "/api/events/list") {
      pollCall++
      if (pollCall === 1) {
        return makeJsonResponse({ event_list: makeEvents(1, 2) })
      }
      if (pollCall === 2) {
        return makeJsonResponse({ event_list: makeEvents(3, 105) })
      }
      if (pollCall === 3) {
        return makeJsonResponse({ event_list: makeEvents(108, 2) })
      }
      return makeJsonResponse({ event_list: [] })
    }
    throw new Error(`Unexpected URL: ${url.toString()}`)
  }) as typeof fetch

  const receivedIds: string[] = []
  const Listener = () => {
    useEventHandler((event) => {
      receivedIds.push(event.event_id)
    })
    return null
  }

  const container = document.createElement("div")
  document.body.appendChild(container)
  const root = createRoot(container)

  try {
    await act(async () => {
      root.render(<Listener />)
    })

    // Poll 1: events 1 and 2
    await act(async () => {
      useRunFrameStore.getState().startPolling()
      await waitForPollComplete()
    })
    expect(
      useRunFrameStore.getState().recentEvents.map((e) => e.event_id),
    ).toEqual(["evt-2", "evt-1"])
    expect(receivedIds).toEqual(["evt-1", "evt-2"])

    // Poll 2: 105 more events (total 107 -> capped to newest 100: evt-107..evt-8)
    await act(async () => {
      await runNextPollTick()
    })
    const afterOverflow = useRunFrameStore.getState().recentEvents
    expect(afterOverflow.length).toBe(100)
    expect(afterOverflow[0].event_id).toBe("evt-107")
    expect(afterOverflow[99].event_id).toBe("evt-8")
    expect(receivedIds.at(-1)).toBe("evt-107")

    // Poll 3: 2 more events AFTER hitting the 100-event cap (evt-108, evt-109)
    await act(async () => {
      await runNextPollTick()
    })
    const afterCap = useRunFrameStore.getState().recentEvents
    expect(afterCap.length).toBe(100)
    expect(afterCap[0].event_id).toBe("evt-109")
    expect(afterCap[1].event_id).toBe("evt-108")
    expect(receivedIds.slice(-2)).toEqual(["evt-108", "evt-109"])
  } finally {
    await act(async () => {
      root.unmount()
    })
    container.remove()
  }
})

test("stopPolling cancels pending timer and repeated startPolling does not spawn duplicate loops", async () => {
  let pollFetchCount = 0

  globalThis.fetch = (async () => {
    pollFetchCount++
    return makeJsonResponse({ event_list: [] })
  }) as typeof fetch

  // Simulate React StrictMode mount -> unmount -> remount
  useRunFrameStore.getState().startPolling()
  useRunFrameStore.getState().stopPolling()
  useRunFrameStore.getState().startPolling()
  await waitForPollComplete()

  const activeTimers = scheduledPolls.filter((p) => !p.cleared)
  expect(activeTimers.length).toBe(1)

  const countBeforeTick = pollFetchCount
  await runNextPollTick()
  expect(pollFetchCount - countBeforeTick).toBe(1)

  // Stopping must clear the scheduled timeout so no further fetches occur
  useRunFrameStore.getState().stopPolling()
  expect(scheduledPolls.filter((p) => !p.cleared).length).toBe(0)
})
