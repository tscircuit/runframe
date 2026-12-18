import { afterEach, expect, mock, spyOn, test } from "bun:test"

mock.module("lib/components/RunFrameWithApi/api-base", () => ({
  API_BASE: "/api",
}))

const { useRunFrameStore: store } = await import(
  "../../lib/components/RunFrameWithApi/store"
)
const initial = store.getInitialState()
const empty = () => Response.json({ event_list: [] })
const update = () =>
  Response.json({
    event_list: [
      {
        event_id: "1",
        event_type: "FILE_UPDATED",
        file_path: "board.tsx",
        created_at: "2030-01-01T00:00:00.000Z",
      },
    ],
  })

// Use a separate event-loop turn for in-flight requests, then drive the
// one-second retry timer manually in this isolated fixture.
const flush = () => new Promise<void>((resolve) => setImmediate(resolve))

function setup() {
  const pending = new Map<number, () => Promise<void>>()
  let id = 0
  spyOn(globalThis, "setTimeout").mockImplementation(((
    fn: () => Promise<void>,
  ) => {
    pending.set(++id, fn)
    return id
  }) as typeof setTimeout)
  spyOn(globalThis, "clearTimeout").mockImplementation((key) => {
    pending.delete(Number(key))
  })
  const request = spyOn(globalThis, "fetch").mockRejectedValue(
    new Error("Unexpected request"),
  )
  const tick = async () => {
    expect(pending.size).toBe(1)
    const [key, fn] = pending.entries().next().value!
    pending.delete(key)
    await fn()
  }
  return { request, tick, pending }
}

afterEach(() => {
  store.getState().stopPolling()
  store.setState(initial, true)
  mock.restore()
})

test("an empty success clears the disconnect without a reload", async () => {
  const { request, tick } = setup()
  request
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(empty())
  initial.startPolling()
  await flush()
  expect(store.getState().error?.message).toBe("offline")
  await tick()
  expect(store.getState().error).toBeNull()
})

test("a non-2xx response with an empty list is not a reconnect", async () => {
  const { request, tick } = setup()
  request.mockResolvedValueOnce(
    Response.json({ event_list: [] }, { status: 503 }),
  )
  request.mockResolvedValueOnce(empty())
  initial.startPolling()
  await flush()
  expect(store.getState().error).not.toBeNull()
  await tick()
  expect(store.getState().error).toBeNull()
})

test("recovery waits for the file read in the batch to finish", async () => {
  const { request, tick } = setup()
  const file = Promise.withResolvers<Response>()
  request
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(update())
    .mockReturnValueOnce(file.promise)
  initial.startPolling()
  await flush()
  const recovery = tick()
  await flush()
  expect(store.getState().error?.message).toBe("offline")
  file.resolve(
    Response.json({ file: { file_path: "board.tsx", text_content: "new" } }),
  )
  await recovery
  expect(store.getState().fsMap.get("board.tsx")).toBe("new")
  expect(store.getState().error).toBeNull()
})

test("a successful poll cannot dismiss a concurrent save failure", async () => {
  const { request, tick } = setup()
  const saveError = new Error("save failed")
  const list = Promise.withResolvers<Response>()
  request
    .mockRejectedValueOnce(new Error("offline"))
    .mockReturnValueOnce(list.promise)
    .mockRejectedValueOnce(saveError)
  initial.startPolling()
  await flush()
  const recovery = tick()
  await initial.upsertFile("new.tsx", "new")
  list.resolve(empty())
  await recovery
  expect(store.getState().error).toBe(saveError)
  request
    .mockRejectedValueOnce(new Error("offline again"))
    .mockResolvedValueOnce(empty())
  await tick()
  await tick()
  expect(store.getState().error).toBe(saveError)
})

test("a late failure after stop and restart cannot disconnect the new poller", async () => {
  const { request, pending } = setup()
  const old = Promise.withResolvers<Response>()
  request.mockReturnValueOnce(old.promise).mockResolvedValueOnce(empty())
  initial.startPolling()
  initial.stopPolling()
  initial.startPolling()
  await flush()
  old.reject(new Error("old connection"))
  await flush()
  expect(store.getState().error).toBeNull()
  expect(pending.size).toBe(1)
  initial.stopPolling()
  expect(pending.size).toBe(0)
})

test("a malformed list cannot clear a failure or start a second timer", async () => {
  const { request, tick } = setup()
  request
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(Response.json({ event_list: {} }))
    .mockResolvedValueOnce(empty())
  initial.startPolling()
  initial.startPolling()
  await flush()
  expect(request).toHaveBeenCalledTimes(1)
  await tick()
  expect(store.getState().error?.message).toBe("Invalid event list")
  await tick()
  expect(store.getState().error).toBeNull()
})

test("a previous session's list cannot clear the new session's failure", async () => {
  const { request, pending } = setup()
  const old = Promise.withResolvers<Response>()
  request
    .mockReturnValueOnce(old.promise)
    .mockRejectedValueOnce(new Error("offline"))
  initial.startPolling()
  initial.stopPolling()
  initial.startPolling()
  await flush()
  old.resolve(update())
  await flush()
  expect(store.getState().error?.message).toBe("offline")
  expect(store.getState().recentEvents).toHaveLength(0)
  expect(request).toHaveBeenCalledTimes(2)
  expect(pending.size).toBe(1)
})

test("an in-flight file from a stopped poller cannot overwrite a new session", async () => {
  const { request, pending } = setup()
  const old = Promise.withResolvers<Response>()
  request
    .mockResolvedValueOnce(update())
    .mockReturnValueOnce(old.promise)
    .mockResolvedValueOnce(empty())
  initial.startPolling()
  await flush()
  expect(request).toHaveBeenCalledTimes(2)
  initial.stopPolling()
  store.setState({ fsMap: new Map([["board.tsx", "current"]]) })
  initial.startPolling()
  await flush()
  old.resolve(
    Response.json({ file: { file_path: "board.tsx", text_content: "old" } }),
  )
  await flush()
  expect(store.getState().fsMap.get("board.tsx")).toBe("current")
  expect(store.getState().recentlySavedFiles).toEqual([])
  expect(pending.size).toBe(1)
})

test("stopping during a file read abandons the rest of the batch", async () => {
  const { request, pending } = setup()
  const file = Promise.withResolvers<Response>()
  const { event_list } = await update().json()
  request
    .mockResolvedValueOnce(
      Response.json({
        event_list: [
          ...event_list,
          { ...event_list[0], event_id: "2", file_path: "other.tsx" },
        ],
      }),
    )
    .mockReturnValueOnce(file.promise)
  initial.startPolling()
  await flush()
  initial.stopPolling()
  file.resolve(
    Response.json({ file: { file_path: "board.tsx", text_content: "old" } }),
  )
  await flush()
  expect(request).toHaveBeenCalledTimes(2)
  expect(store.getState().recentlySavedFiles).toEqual([])
  expect(pending.size).toBe(0)
})
