import { expect, mock, test } from "bun:test"
import fileServer from "@tscircuit/file-server/dist/bundle"

const origin = "http://runframe.test"
mock.module("../../lib/components/RunFrameWithApi/api-base", () => ({
  API_BASE: origin,
}))

const { useRunFrameStore: store } = await import(
  "../../lib/components/RunFrameWithApi/store"
)

const post = async (path: string, body: Record<string, string>) => {
  const response = await fileServer.makeRequest(
    new Request(origin + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  )
  expect(response.status).toBe(200)
}

const rename = (from: string, to: string) =>
  post("/files/rename", { old_file_path: from, new_file_path: to })

const write = (file_path: string, text_content: string) =>
  post("/files/upsert", { file_path, text_content })

test("rename chains retain only the live paths and their latest contents", async () => {
  const reads: string[] = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async (input: string) => {
    const url = new URL(input)
    if (url.pathname === "/files/get") {
      reads.push(url.searchParams.get("file_path")!)
    }
    return fileServer.makeRequest(new Request(url))
  }) as typeof fetch

  try {
    await write("board.tsx", "original")
    await write("icon.png", "image")
    await write("unchanged.ts", "keep")
    await store.getState().loadInitialFiles()
    await post("/events/reset", {})
    store.setState({ lastEventTime: null })
    reads.length = 0

    await write("sibling.ts", "first")
    await rename("board.tsx", "temporary.tsx")
    await write("temporary.tsx", "updated")
    await rename("temporary.tsx", "new board.tsx")
    await rename("icon.png", "logo.png")
    await write("sibling.ts", "last")

    const response = await fileServer.makeRequest(
      new Request(origin + "/events/list"),
    )
    const { event_list } = await response.json()

    await new Promise<void>((resolve) => {
      const unsubscribe = store.subscribe((state, prev) => {
        if (state.error || state.fsMap !== prev.fsMap) {
          unsubscribe()
          resolve()
        }
      })
      store.getState().startPolling()
    })

    const { fsMap, error, recentlySavedFiles } = store.getState()
    expect(error).toBeNull()
    expect(store.getState().recentEvents).toEqual(event_list)
    expect(store.getState().lastEventTime).toBe(event_list.at(-1).created_at)
    expect(Object.fromEntries(fsMap)).toEqual({
      "new board.tsx": "updated",
      "logo.png": "__STATIC_ASSET__",
      "unchanged.ts": "keep",
      "sibling.ts": "last",
    })
    expect(recentlySavedFiles).toEqual(["sibling.ts", "new board.tsx"])
    expect(reads).toEqual(["new board.tsx", "sibling.ts"])
  } finally {
    store.getState().stopPolling()
    globalThis.fetch = originalFetch
  }
})
