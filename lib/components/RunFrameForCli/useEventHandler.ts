import { useEffect, useRef } from "react"
import { useRunFrameStore } from "../RunFrameWithApi/store"
import type { RunFrameEvent } from "../RunFrameWithApi/types"

export const useEventHandler = (callback: (event: RunFrameEvent) => void) => {
  const lastProcessedEventId = useRef<string | null>(null)
  const callbackRef = useRef(callback)
  callbackRef.current = callback
  const recentEvents = useRunFrameStore((state) => state.recentEvents)

  useEffect(() => {
    if (recentEvents.length === 0) return

    let startIndex = 0
    if (lastProcessedEventId.current !== null) {
      for (let i = recentEvents.length - 1; i >= 0; i--) {
        if (recentEvents[i].event_id === lastProcessedEventId.current) {
          startIndex = i + 1
          break
        }
      }
    }

    if (startIndex >= recentEvents.length) return

    for (let i = startIndex; i < recentEvents.length; i++) {
      callbackRef.current(recentEvents[i])
    }
    lastProcessedEventId.current =
      recentEvents[recentEvents.length - 1].event_id
  }, [recentEvents])
}
