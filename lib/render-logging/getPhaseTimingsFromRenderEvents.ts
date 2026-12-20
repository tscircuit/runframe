import { orderedRenderPhases } from "@tscircuit/core"
import type { RenderEvent } from "./RenderLog"

/**
 * Given a list of render events, return a map of how much time was spent in each
 * render phase.
 *
 * To get the time spent in each phase, you have to find the end event for each
 * start event and subtract the createdAt of the start event from the createdAt
 */
export const getPhaseTimingsFromRenderEvents = (
  renderEvents: RenderEvent[],
): Record<string, number> => {
  const phaseTimings: Record<string, number> = {}
  if (!renderEvents) return phaseTimings

  for (const renderPhase of orderedRenderPhases) {
    phaseTimings[renderPhase] = 0
  }

  // Create a map to store start events by phase and renderId
  const startEvents = new Map<string, RenderEvent>()

  for (const event of renderEvents) {
    const [, , phase, eventType] = event.type.split(":")
    if (!phase) continue
    const key = `${phase}:${event.renderId}`

    // For start events, store them in the map keyed by phase+renderId
    if (eventType === "start") {
      startEvents.set(key, event)
      continue
    }

    // For end events, find matching start event and calculate duration
    if (eventType === "end") {
      const startEvent = startEvents.get(key)
      if (startEvent) {
        startEvents.delete(key)
        const duration = event.createdAt - startEvent.createdAt
        if (Number.isFinite(duration)) {
          const current = Object.prototype.hasOwnProperty.call(
            phaseTimings,
            phase,
          )
            ? phaseTimings[phase]
            : 0
          phaseTimings[phase] = current + duration
        }
      }
    }
  }

  return phaseTimings
}
