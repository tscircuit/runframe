import { applyEditEventsToManualEditsFile } from "@tscircuit/core"
import type { ManualEditEvent } from "@tscircuit/props"
import type { CircuitJson } from "circuit-json"
import Debug from "lib/utils/debug"
import { create } from "zustand"
import { devtools, persist } from "zustand/middleware"
import { API_BASE } from "./api-base"
import { isDynamicFilePath } from "./isDynamicFilePath"
import type {
  File,
  FileContent,
  FilePath,
  RunFrameEvent,
  RunFrameState,
} from "./types"

const debug = Debug.extend("store")

const MAX_RECENT_EVENTS = 100

let pollTimeoutId: ReturnType<typeof setTimeout> | null = null
let pollSessionId = 0

function extractNewEventsNewestFirst(
  existing: RunFrameEvent[],
  incoming: RunFrameEvent[],
): RunFrameEvent[] {
  const existingIds = new Set(existing.map((event) => event.event_id))
  const seen = new Set<string>()
  const newEvents: RunFrameEvent[] = []
  for (let i = incoming.length - 1; i >= 0; i--) {
    const event = incoming[i]
    if (!existingIds.has(event.event_id) && !seen.has(event.event_id)) {
      seen.add(event.event_id)
      newEvents.push(event)
    }
  }
  return newEvents
}

function mergeRecentEvents(
  existing: RunFrameEvent[],
  newEventsNewestFirst: RunFrameEvent[],
): RunFrameEvent[] {
  return [...newEventsNewestFirst, ...existing].slice(0, MAX_RECENT_EVENTS)
}

export const selectObservableEvents = (
  state: Pick<RunFrameState, "recentEvents" | "latestEventBatch">,
): RunFrameEvent[] =>
  state.latestEventBatch.length > state.recentEvents.length
    ? state.latestEventBatch
    : state.recentEvents

async function upsertFileApi(
  path: FilePath,
  content: FileContent,
): Promise<File> {
  const response = await fetch(`${API_BASE}/files/upsert`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ file_path: path, text_content: content }),
  })
  if (!response.ok) {
    throw new Error(
      `Failed to upsert file "${path}" (${response.status} ${response.statusText})`,
    )
  }
  const data = await response.json()
  return data.file
}

async function getFileApi(path: FilePath): Promise<File | null> {
  const response = await fetch(
    `${API_BASE}/files/get?file_path=${encodeURIComponent(path)}`,
  )
  if (response.status === 404) {
    return null
  }
  if (!response.ok) {
    throw new Error(
      `Failed to fetch file "${path}" (${response.status} ${response.statusText})`,
    )
  }
  const data = await response.json()
  return data.file ?? null
}

async function getEvents(since: string | null): Promise<RunFrameEvent[]> {
  const url = since
    ? `${API_BASE}/events/list?since=${encodeURIComponent(since)}`
    : `${API_BASE}/events/list`
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(
      `Failed to fetch events (${response.status} ${response.statusText})`,
    )
  }
  const data = await response.json()
  return data.event_list ?? []
}

async function getInitialFilesFromApi(): Promise<Map<FilePath, FileContent>> {
  const response = await fetch(`${API_BASE}/files/list`)
  if (!response.ok) {
    throw new Error(
      `Failed to list files (${response.status} ${response.statusText})`,
    )
  }
  const { file_list } = (await response.json()) as {
    file_list: Array<{ file_id: string; file_path: string }>
  }

  const fileMap = new Map<FilePath, FileContent>()

  for (const file of file_list) {
    if (isDynamicFilePath(file.file_path)) {
      const fullFile = await getFileApi(file.file_path)
      if (fullFile) {
        fileMap.set(file.file_path, fullFile.text_content ?? "")
      }
      continue
    }
    fileMap.set(file.file_path, "__STATIC_ASSET__")
  }

  return fileMap
}

const MANUAL_EDITS_FILE_PATHS: readonly FilePath[] = [
  "manual-edits.json",
  "manual_edits.json",
]

// Files that should not be tracked in recently saved
const IGNORED_SAVED_FILES = MANUAL_EDITS_FILE_PATHS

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
      latestEventBatch: [],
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
          if (!file) return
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
        if (pollTimeoutId !== null) {
          clearTimeout(pollTimeoutId)
          pollTimeoutId = null
        }
        const sessionId = ++pollSessionId

        const poll = async () => {
          const state = get()
          if (!state.isPolling || sessionId !== pollSessionId) return

          const wasDisconnected = state.error !== null

          try {
            const events = await getEvents(state.lastEventTime)
            if (!get().isPolling || sessionId !== pollSessionId) return

            let resyncedFsMap: Map<FilePath, FileContent> | null = null
            if (wasDisconnected) {
              resyncedFsMap = await getInitialFilesFromApi()
              if (!get().isPolling || sessionId !== pollSessionId) return
            }

            const fileUpdates = new Map<FilePath, FileContent | null>()
            const savedFilePaths: FilePath[] = []

            if (events.length > 0) {
              debug(
                "received events",
                events.map((e) => e.event_type),
              )

              for (const event of events) {
                if (event.event_type === "FILE_UPDATED") {
                  // Don't update the manual edits file if we're the ones who changed it
                  if (
                    MANUAL_EDITS_FILE_PATHS.includes(event.file_path) &&
                    Date.now() - get().lastManualEditsChangeSentAt < 1000
                  ) {
                    continue
                  }
                  if (resyncedFsMap !== null) {
                    // Full snapshot fetched after getEvents already has current content
                    if (resyncedFsMap.has(event.file_path)) {
                      savedFilePaths.push(event.file_path)
                    }
                    continue
                  }
                  const file = await getFileApi(event.file_path)
                  if (!get().isPolling || sessionId !== pollSessionId) return
                  if (!file) {
                    fileUpdates.set(event.file_path, null)
                    continue
                  }
                  if (isDynamicFilePath(file.file_path)) {
                    fileUpdates.set(file.file_path, file.text_content ?? "")
                  } else {
                    fileUpdates.set(file.file_path, "__STATIC_ASSET__")
                  }
                  savedFilePaths.push(event.file_path)
                } else if (
                  event.event_type === "FILE_DELETED" &&
                  resyncedFsMap === null
                ) {
                  fileUpdates.set(event.file_path, null)
                }
              }
            }

            if (!get().isPolling || sessionId !== pollSessionId) return

            const newLastEventTime =
              events.length > 0
                ? events.reduce(
                    (latest, event) =>
                      event.created_at > latest ? event.created_at : latest,
                    events[0].created_at,
                  )
                : null

            const shouldUpdateState =
              wasDisconnected ||
              events.length > 0 ||
              fileUpdates.size > 0 ||
              get().latestEventBatch.length > 0

            if (shouldUpdateState) {
              set((currentState) => {
                const nextState: Partial<RunFrameState> = {}

                if (currentState.error !== null) {
                  nextState.error = null
                }

                if (events.length > 0) {
                  const newEvents = extractNewEventsNewestFirst(
                    currentState.recentEvents,
                    events,
                  )
                  if (newEvents.length > 0) {
                    nextState.latestEventBatch = newEvents
                    nextState.recentEvents = mergeRecentEvents(
                      currentState.recentEvents,
                      newEvents,
                    )
                  } else if (currentState.latestEventBatch.length > 0) {
                    nextState.latestEventBatch = []
                  }
                } else if (currentState.latestEventBatch.length > 0) {
                  nextState.latestEventBatch = []
                }

                if (
                  newLastEventTime &&
                  (!currentState.lastEventTime ||
                    newLastEventTime > currentState.lastEventTime)
                ) {
                  nextState.lastEventTime = newLastEventTime
                }

                if (resyncedFsMap !== null || fileUpdates.size > 0) {
                  const nextFsMap = new Map(resyncedFsMap ?? currentState.fsMap)
                  const preserveLocalManualEdits =
                    Date.now() - currentState.lastManualEditsChangeSentAt < 1000
                  if (resyncedFsMap !== null && preserveLocalManualEdits) {
                    for (const manualEditsPath of MANUAL_EDITS_FILE_PATHS) {
                      if (currentState.fsMap.has(manualEditsPath)) {
                        nextFsMap.set(
                          manualEditsPath,
                          currentState.fsMap.get(manualEditsPath)!,
                        )
                      }
                    }
                  }
                  for (const [filePath, content] of fileUpdates) {
                    if (
                      preserveLocalManualEdits &&
                      MANUAL_EDITS_FILE_PATHS.includes(filePath)
                    ) {
                      continue
                    }
                    if (content === null) {
                      nextFsMap.delete(filePath)
                    } else {
                      nextFsMap.set(filePath, content)
                    }
                  }
                  debug("updating fsMap, fsUpdateCount:", fileUpdates.size)
                  nextState.fsMap = nextFsMap
                }

                return nextState
              })

              for (const filePath of savedFilePaths) {
                get().addRecentlySavedFile(filePath)
              }
            }
          } catch (error) {
            if (!get().isPolling || sessionId !== pollSessionId) return
            set({ error: error as Error })
          }

          // Schedule next poll
          if (get().isPolling && sessionId === pollSessionId) {
            pollTimeoutId = setTimeout(poll, 1000)
          }
        }

        set({ isPolling: true })
        poll()
      },

      stopPolling: () => {
        pollSessionId += 1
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
