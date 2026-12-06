import { applyEditEventsToManualEditsFile } from "@tscircuit/core"
import type { ManualEditEvent } from "@tscircuit/props"
import type { CircuitJson } from "circuit-json"
import Debug from "lib/utils/debug"
import { create } from "zustand"
import { devtools, persist } from "zustand/middleware"
import { API_BASE } from "./api-base"
import type {
  File,
  FileContent,
  FilePath,
  FileUpdatedEvent,
  RunFrameEvent,
  RunFrameState,
} from "./types"
import { isDynamicFilePath } from "./isDynamicFilePath"

const debug = Debug.extend("store")

let pollTimeoutId: ReturnType<typeof setTimeout> | null = null
let pollGeneration = 0

function assertOkResponse(response: Response, label: string) {
  if (!response.ok) {
    throw new Error(`${label} failed with HTTP ${response.status}`)
  }
}

async function upsertFileApi(
  path: FilePath,
  content: FileContent,
): Promise<File> {
  const response = await fetch(`${API_BASE}/files/upsert`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ file_path: path, text_content: content }),
  })
  assertOkResponse(response, "POST /files/upsert")
  const data = await response.json()
  return data.file
}

async function getFileApi(path: FilePath): Promise<File> {
  const response = await fetch(
    `${API_BASE}/files/get?file_path=${encodeURIComponent(path)}`,
  )
  assertOkResponse(response, `GET /files/get (${path})`)
  const data = await response.json()
  return data.file
}

async function getEvents(since: string | null): Promise<FileUpdatedEvent[]> {
  const url = since
    ? `${API_BASE}/events/list?since=${encodeURIComponent(since)}`
    : `${API_BASE}/events/list`
  const response = await fetch(url)
  assertOkResponse(response, "GET /events/list")
  const data = await response.json()
  return data.event_list ?? []
}

async function getInitialFilesFromApi(): Promise<Map<FilePath, FileContent>> {
  const response = await fetch(`${API_BASE}/files/list`)
  assertOkResponse(response, "GET /files/list")
  const { file_list } = (await response.json()) as {
    file_list: Array<{ file_id: string; file_path: string }>
  }

  const fileMap = new Map<FilePath, FileContent>()

  for (const file of file_list) {
    if (isDynamicFilePath(file.file_path)) {
      const fullFile = await getFileApi(file.file_path)
      fileMap.set(file.file_path, fullFile.text_content)
      continue
    }
    fileMap.set(file.file_path, "__STATIC_ASSET__")
  }

  return fileMap
}

// Files that should not be tracked in recently saved
const IGNORED_SAVED_FILES = ["manual-edits.json", "manual_edits.json"]

// Create store
export const useRunFrameStore = create<RunFrameState>()(
  devtools(
    (set, get) => ({
      fsMap: new Map(),
      lastEventTime: new Date().toISOString(),
      isPolling: false,
      error: null,
      circuitJson: null,
      lastManualEditsChangeSentAt: 0,
      recentEvents: [],
      simulateScenarioOrder: undefined,
      currentMainComponentPath: null,
      recentlySavedFiles: [],

      loadInitialFiles: async () => {
        const fsMap = await getInitialFilesFromApi()
        debug("loaded initial files", { fsMap })
        set({ fsMap })
      },

      upsertFile: async (path, content) => {
        try {
          const file = await upsertFileApi(path, content)
          set((state) => ({
            fsMap: new Map(state.fsMap).set(file.file_path, file.text_content),
          }))
        } catch (error) {
          set({ error: error as Error })
        }
      },

      getFile: async (path) => {
        try {
          const file = await getFileApi(path)
          set((state) => ({
            fsMap: new Map(state.fsMap).set(file.file_path, file.text_content),
          }))
        } catch (error) {
          set({ error: error as Error })
        }
      },

      setCircuitJson: (circuitJson: CircuitJson | null) => {
        if (circuitJson === get().circuitJson) return
        set({ circuitJson })
      },

      addRecentlySavedFile: (path: FilePath) => {
        set((state) => {
          // Don't track ignored files like manual-edits.json
          if (IGNORED_SAVED_FILES.includes(path)) return state
          // Only track actual source files
          if (!isDynamicFilePath(path)) return state

          const filtered = state.recentlySavedFiles.filter((f) => f !== path)
          return {
            recentlySavedFiles: [path, ...filtered].slice(0, 10),
          }
        })
      },

      startPolling: () => {
        if (get().isPolling) return
        const generation = ++pollGeneration

        const poll = async () => {
          const state = get()
          if (!state.isPolling || generation !== pollGeneration) return

          try {
            const wasDisconnected = state.error !== null
            const events = await getEvents(state.lastEventTime)

            if (!get().isPolling || generation !== pollGeneration) return

            if (wasDisconnected) {
              // Resync full file snapshot after disconnect so files deleted while
              // the dev server was stopped do not remain stale in fsMap.
              const preResyncFsMap = get().fsMap
              const resyncedFsMap = await getInitialFilesFromApi()

              if (!get().isPolling || generation !== pollGeneration) return

              set((currentState) => {
                const nextFsMap = new Map(resyncedFsMap)
                if (currentState.fsMap !== preResyncFsMap) {
                  for (const [path, content] of currentState.fsMap.entries()) {
                    if (preResyncFsMap.get(path) !== content) {
                      nextFsMap.set(path, content)
                    }
                  }
                }

                const nextState: Partial<RunFrameState> = {
                  fsMap: nextFsMap,
                  error: null,
                }

                if (events.length > 0) {
                  nextState.recentEvents = [
                    ...currentState.recentEvents,
                    ...events,
                  ].slice(-100)
                  nextState.lastEventTime = events[events.length - 1].created_at
                }

                return nextState
              })

              for (const event of events) {
                if (event.event_type === "FILE_UPDATED") {
                  get().addRecentlySavedFile(event.file_path)
                }
              }
            } else if (events.length > 0) {
              const newLastEventTime = events[events.length - 1].created_at

              debug(
                "received events",
                events.map((e) => e.event_type),
              )

              // Fetch all updated files before advancing lastEventTime or mutating
              // fsMap so a mid-batch failure leaves the cursor intact for retry.
              const batchFileChanges = new Map<FilePath, FileContent | null>()
              const recentlySavedPaths: FilePath[] = []

              for (const event of events) {
                if (event.event_type === "FILE_UPDATED") {
                  const file = await getFileApi(event.file_path)
                  // Don't update the manual edits file if we're the ones who changed it
                  if (
                    event.file_path === "manual_edits.json" &&
                    Date.now() - get().lastManualEditsChangeSentAt < 1000
                  ) {
                    continue
                  }
                  if (isDynamicFilePath(file.file_path)) {
                    batchFileChanges.set(
                      file.file_path,
                      file.text_content ?? "",
                    )
                  } else {
                    batchFileChanges.set(file.file_path, "__STATIC_ASSET__")
                  }
                  recentlySavedPaths.push(event.file_path)
                } else if (event.event_type === "FILE_DELETED") {
                  batchFileChanges.set(event.file_path, null)
                }
              }

              if (!get().isPolling || generation !== pollGeneration) return

              set((currentState) => {
                const nextState: Partial<RunFrameState> = {
                  recentEvents: [...currentState.recentEvents, ...events].slice(
                    -100,
                  ),
                  lastEventTime: newLastEventTime,
                  error: null,
                }

                if (batchFileChanges.size > 0) {
                  debug("updating fsMap, fsUpdateCount:", batchFileChanges.size)
                  const nextFsMap = new Map(currentState.fsMap)
                  for (const [path, content] of batchFileChanges.entries()) {
                    if (content === null) {
                      nextFsMap.delete(path)
                    } else {
                      nextFsMap.set(path, content)
                    }
                  }
                  nextState.fsMap = nextFsMap
                }

                return nextState
              })

              for (const path of recentlySavedPaths) {
                get().addRecentlySavedFile(path)
              }
            }
          } catch (error) {
            if (!get().isPolling || generation !== pollGeneration) return
            set({ error: error as Error })
          }

          if (!get().isPolling || generation !== pollGeneration) return
          // Schedule next poll
          pollTimeoutId = setTimeout(poll, 1000)
        }

        set({ isPolling: true })
        poll()
      },

      stopPolling: () => {
        pollGeneration++
        if (pollTimeoutId !== null) {
          clearTimeout(pollTimeoutId)
          pollTimeoutId = null
        }
        set({ isPolling: false })
      },

      pushEvent: async (
        event: Omit<RunFrameEvent, "event_id" | "created_at">,
      ) => {
        await fetch(`${API_BASE}/events/create`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(event),
        })
      },

      applyEditEventsAndUpdateManualEditsJson: async (
        editEvents: ManualEditEvent[],
      ) => {
        debug("applyEditEventsAndUpdateManualEditsJson", { editEvents })
        const state = get()
        if (!state.circuitJson) return

        const manualEditsJson = state.fsMap.get("manual-edits.json")
        const manualEdits = manualEditsJson ? JSON.parse(manualEditsJson) : {}

        // TODO apply manual edit events to manual edits file
        const updatedManualEditsFileContent = applyEditEventsToManualEditsFile({
          circuitJson: state.circuitJson as any,
          editEvents,
          manualEditsFile: manualEdits,
        })
        debug("updatedManualEditsFileContent", updatedManualEditsFileContent)

        set((state) => ({
          lastManualEditsChangeSentAt: Date.now(),
          fsMap: new Map(state.fsMap).set(
            "manual-edits.json",
            JSON.stringify(updatedManualEditsFileContent),
          ),
        }))

        await upsertFileApi(
          "manual-edits.json",
          JSON.stringify(updatedManualEditsFileContent, null, 2),
        )
      },

      setSimulateScenarioOrder: (scenarioOrder?: string) =>
        set({ simulateScenarioOrder: scenarioOrder }),

      setCurrentMainComponentPath: (path: string | null) =>
        set({ currentMainComponentPath: path }),
    }),
    { name: "run-frame-store" },
  ),
)
