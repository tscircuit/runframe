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

    const lastIndex =
      lastProcessedEventId.current === null
        ? -1
        : recentEvents.findIndex(
            (event) => event.event_id === lastProcessedEventId.current,
          )

    const newEvents =
      lastIndex === -1 ? recentEvents : recentEvents.slice(lastIndex + 1)

    if (newEvents.length === 0) return

    for (const event of newEvents) {
      callbackRef.current(event)
    }
    lastProcessedEventId.current = newEvents[newEvents.length - 1].event_id
  }, [recentEvents])
}
