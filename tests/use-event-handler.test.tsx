import { expect, test } from "bun:test"
import { JSDOM } from "jsdom"
import { act } from "react"
import { createRoot } from "react-dom/client"
import type { RunFrameEvent } from "../lib/components/RunFrameWithApi/types"

const makeFileEvent = (index: number): RunFrameEvent => ({
  event_id: `evt-${index}`,
  event_type: "FILE_UPDATED",
  file_path: `file-${index}.tsx`,
  created_at: new Date(1_700_000_000_000 + index * 1000).toISOString(),
})

const setupDom = () => {
  const dom = new JSDOM('<div id="root"></div>', {
    url: "http://localhost:3020/",
  })
  const prevWindow = globalThis.window
  const prevDocument = globalThis.document
  const prevActEnv = (globalThis as any).IS_REACT_ACT_ENVIRONMENT

  Object.defineProperty(globalThis, "window", {
    configurable: true,
    writable: true,
    value: dom.window,
  })
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    writable: true,
    value: dom.window.document,
  })
  Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", {
    configurable: true,
    writable: true,
    value: true,
  })

  return () => {
    dom.window.close()
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      writable: true,
      value: prevWindow,
    })
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      writable: true,
      value: prevDocument,
    })
    Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", {
      configurable: true,
      writable: true,
      value: prevActEnv,
    })
  }
}

test("useEventHandler delivers every new event in order across updates and rolling 100-event history", async () => {
  const teardownDom = setupDom()
  const { useRunFrameStore } = await import(
    "../lib/components/RunFrameWithApi/store"
  )
  const { useEventHandler } = await import(
    "../lib/components/RunFrameForCli/useEventHandler"
  )

  useRunFrameStore.setState({ recentEvents: [] })

  const seen: string[] = []
  const Harness = ({ tick }: { tick: number }) => {
    void tick
    useEventHandler((event) => {
      seen.push(event.event_id)
    })
    return null
  }

  const root = createRoot(document.getElementById("root")!)
  try {
    await act(async () => {
      root.render(<Harness tick={0} />)
    })

    // First event arrives
    await act(async () => {
      useRunFrameStore.setState({ recentEvents: [makeFileEvent(1)] })
    })
    expect(seen).toEqual(["evt-1"])

    // Unrelated re-render with a fresh inline callback must not replay evt-1
    await act(async () => {
      root.render(<Harness tick={1} />)
    })
    expect(seen).toEqual(["evt-1"])

    // Second and third events arrive in a single poll batch
    await act(async () => {
      useRunFrameStore.setState({
        recentEvents: [makeFileEvent(1), makeFileEvent(2), makeFileEvent(3)],
      })
    })
    expect(seen).toEqual(["evt-1", "evt-2", "evt-3"])

    // Sliding 100-event window advances past evt-1
    const window100 = Array.from({ length: 100 }, (_, i) =>
      makeFileEvent(i + 2),
    )
    await act(async () => {
      useRunFrameStore.setState({ recentEvents: window100 })
    })
    expect(seen.at(-1)).toBe("evt-101")
    expect(seen).toHaveLength(101)
  } finally {
    await act(async () => {
      root.unmount()
    })
    useRunFrameStore.setState({ recentEvents: [] })
    teardownDom()
  }
})

test("store polling retains the newest 100 recentEvents instead of dropping events after 100", async () => {
  const teardownDom = setupDom()
  const { useRunFrameStore } = await import(
    "../lib/components/RunFrameWithApi/store"
  )

  const existingEvents = Array.from({ length: 99 }, (_, i) =>
    makeFileEvent(i + 1),
  )
  const newBatch = [makeFileEvent(100), makeFileEvent(101), makeFileEvent(102)]

  const originalFetch = globalThis.fetch
  const originalSetTimeout = globalThis.setTimeout
  let pollCalls = 0

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes("/events/list")) {
      pollCalls++
      return new Response(
        JSON.stringify({ event_list: pollCalls === 1 ? newBatch : [] }),
        { headers: { "Content-Type": "application/json" } },
      )
    }
    return new Response(
      JSON.stringify({
        file: {
          file_path: "file.tsx",
          text_content: "export default () => null",
        },
      }),
      { headers: { "Content-Type": "application/json" } },
    )
  }) as typeof fetch

  globalThis.setTimeout = (() => 0) as unknown as typeof setTimeout

  try {
    useRunFrameStore.setState({
      recentEvents: existingEvents,
      isPolling: false,
      fsMap: new Map(),
      lastEventTime: existingEvents.at(-1)!.created_at,
    })

    useRunFrameStore.getState().startPolling()
    await new Promise((resolve) => originalSetTimeout(resolve, 50))
    useRunFrameStore.getState().stopPolling()

    const { recentEvents } = useRunFrameStore.getState()
    expect(recentEvents).toHaveLength(100)
    expect(recentEvents[0]!.event_id).toBe("evt-3")
    expect(recentEvents.at(-1)!.event_id).toBe("evt-102")
  } finally {
    useRunFrameStore.getState().stopPolling()
    globalThis.fetch = originalFetch
    globalThis.setTimeout = originalSetTimeout
    useRunFrameStore.setState({ recentEvents: [], isPolling: false })
    teardownDom()
  }
})
