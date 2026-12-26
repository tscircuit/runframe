import { useEffect, useRef } from "react"
import { useRunFrameStore } from "../RunFrameWithApi/store"
import type { RunFrameEvent } from "../RunFrameWithApi/types"

export const useEventHandler = (callback: (event: RunFrameEvent) => void) => {
  const lastProcessedEventId = useRef<string | null>(null)
  const hasInitialized = useRef(false)
  const recentEvents = useRunFrameStore((state) => state.recentEvents)

  useEffect(() => {
    if (recentEvents.length === 0) {
      hasInitialized.current = true
      return
    }

    if (!hasInitialized.current) {
      hasInitialized.current = true
      const latestEvent = recentEvents[0]
      callback(latestEvent)
      lastProcessedEventId.current = latestEvent.event_id
      return
    }

    const lastIdx = lastProcessedEventId.current
      ? recentEvents.findIndex(
          (e) => e.event_id === lastProcessedEventId.current,
        )
      : recentEvents.length

    const unseenEvents =
      lastIdx === -1 ? recentEvents : recentEvents.slice(0, lastIdx)

    if (unseenEvents.length === 0) return

    for (let i = unseenEvents.length - 1; i >= 0; i--) {
      callback(unseenEvents[i])
    }
    lastProcessedEventId.current = unseenEvents[0].event_id
  }, [recentEvents, callback])
}
