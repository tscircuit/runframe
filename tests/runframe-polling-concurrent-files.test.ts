import { afterEach, beforeAll, beforeEach, expect, mock, test } from "bun:test"
import type { useRunFrameStore as Store } from "../lib/components/RunFrameWithApi/store"

let store: typeof Store
let initialState: ReturnType<typeof store.getState>
const originalFetch = globalThis.fetch
const originalSetTimeout = globalThis.setTimeout
let scheduled: () => void = () => {}

function createDeferred() {
  let resolve!: () => void
  const promise = new Promise<void>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

beforeAll(async () => {
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, "window")
  Object.defineProperty(globalThis, "window", { configurable: true, value: {} })
  try {
    store = (await import("../lib/components/RunFrameWithApi/store"))
      .useRunFrameStore
    initialState = store.getState()
  } finally {
    if (windowDescriptor) {
      Object.defineProperty(globalThis, "window", windowDescriptor)
    } else {
      Reflect.deleteProperty(globalThis, "window")
    }
  }
})

beforeEach(() => {
  store.setState(initialState, true)
  scheduled = () => {}
  globalThis.setTimeout = (() => {
    scheduled()
    return 0
  }) as unknown as typeof setTimeout
})

afterEach(() => {
  store.getState().stopPolling()
  store.setState(initialState, true)
  globalThis.fetch = originalFetch
  globalThis.setTimeout = originalSetTimeout
})

for (const delayedRequest of ["events", "file"] as const) {
  test(`polling preserves independent saves while the ${delayedRequest} request is pending`, async () => {
    const pending = createDeferred()
    const requestStarted = createDeferred()
    const pollFinished = createDeferred()
    scheduled = pollFinished.resolve

    const events = [
      {
        event_id: "1",
        event_type: "FILE_UPDATED",
        file_path: "remote.tsx",
        created_at: "2026-01-01T00:00:01.000Z",
      },
      {
        event_id: "2",
        event_type: "FILE_DELETED",
        file_path: "deleted.tsx",
        created_at: "2026-01-01T00:00:02.000Z",
      },
    ]

    store.setState({
      fsMap: new Map([
        ["existing.tsx", "before"],
        ["deleted.tsx", "remove me"],
      ]),
    })

    globalThis.fetch = mock(async (input: string, init?: RequestInit) => {
      if (input.includes("/files/upsert")) {
        return Response.json({ file: JSON.parse(init!.body as string) })
      }
      const isEvents = input.includes("/events/list")
      if ((delayedRequest === "events") === isEvents) {
        requestStarted.resolve()
        await pending.promise
      }
      return Response.json(
        isEvents
          ? { event_list: events }
          : {
              file: {
                file_path: "remote.tsx",
                text_content: "remote update",
              },
            },
      )
    }) as unknown as typeof fetch

    store.getState().startPolling()
    await requestStarted.promise
    await store.getState().upsertFile("existing.tsx", "local update")
    await store.getState().upsertFile("new.tsx", "local addition")
    pending.resolve()
    await pollFinished.promise

    expect(store.getState().error).toBeNull()
    expect(store.getState().fsMap).toEqual(
      new Map([
        ["existing.tsx", "local update"],
        ["new.tsx", "local addition"],
        ["remote.tsx", "remote update"],
      ]),
    )
  })
}

test("polling preserves batch event ordering for repeated updates and deletions", async () => {
  const pollFinished = createDeferred()
  scheduled = pollFinished.resolve

  const events = [
    {
      event_id: "1",
      event_type: "FILE_UPDATED",
      file_path: "recreated.tsx",
      created_at: "2026-01-01T00:00:01.000Z",
    },
    {
      event_id: "2",
      event_type: "FILE_DELETED",
      file_path: "recreated.tsx",
      created_at: "2026-01-01T00:00:02.000Z",
    },
    {
      event_id: "3",
      event_type: "FILE_UPDATED",
      file_path: "recreated.tsx",
      created_at: "2026-01-01T00:00:03.000Z",
    },
    {
      event_id: "4",
      event_type: "FILE_UPDATED",
      file_path: "removed.tsx",
      created_at: "2026-01-01T00:00:04.000Z",
    },
    {
      event_id: "5",
      event_type: "FILE_DELETED",
      file_path: "removed.tsx",
      created_at: "2026-01-01T00:00:05.000Z",
    },
  ]

  let recreatedCalls = 0
  store.setState({
    fsMap: new Map([["local.tsx", "keep"]]),
  })

  globalThis.fetch = mock(async (input: string) => {
    if (input.includes("/events/list")) {
      return Response.json({ event_list: events })
    }
    if (input.includes("recreated.tsx")) {
      recreatedCalls++
      return Response.json({
        file: {
          file_path: "recreated.tsx",
          text_content: `version ${recreatedCalls}`,
        },
      })
    }
    return Response.json({
      file: { file_path: "removed.tsx", text_content: "temporary" },
    })
  }) as unknown as typeof fetch

  store.getState().startPolling()
  await pollFinished.promise

  expect(store.getState().error).toBeNull()
  expect(store.getState().fsMap).toEqual(
    new Map([
      ["local.tsx", "keep"],
      ["recreated.tsx", "version 2"],
    ]),
  )
})

test("polling checks latest lastManualEditsChangeSentAt when skipping manual_edits.json", async () => {
  const pending = createDeferred()
  const requestStarted = createDeferred()
  const pollFinished = createDeferred()
  scheduled = pollFinished.resolve

  const events = [
    {
      event_id: "1",
      event_type: "FILE_UPDATED",
      file_path: "manual_edits.json",
      created_at: "2026-01-01T00:00:01.000Z",
    },
  ]

  store.setState({
    lastManualEditsChangeSentAt: 0,
    fsMap: new Map([["manual_edits.json", '{"local":true}']]),
  })

  globalThis.fetch = mock(async (input: string) => {
    if (input.includes("/events/list")) {
      return Response.json({ event_list: events })
    }
    requestStarted.resolve()
    await pending.promise
    return Response.json({
      file: {
        file_path: "manual_edits.json",
        text_content: '{"stale":true}',
      },
    })
  }) as unknown as typeof fetch

  store.getState().startPolling()
  await requestStarted.promise
  store.setState({ lastManualEditsChangeSentAt: Date.now() })
  pending.resolve()
  await pollFinished.promise

  expect(store.getState().error).toBeNull()
  expect(store.getState().fsMap.get("manual_edits.json")).toBe('{"local":true}')
})
