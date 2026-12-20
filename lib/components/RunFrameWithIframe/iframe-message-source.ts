export function isRunFramePropsMessageFromParent(
  event: Pick<MessageEvent, "source" | "data">,
  parent: Window,
) {
  return (
    Boolean(parent) &&
    event.source === parent &&
    event.data !== null &&
    typeof event.data === "object" &&
    !Array.isArray(event.data) &&
    event.data.runframe_props !== null &&
    typeof event.data.runframe_props === "object" &&
    !Array.isArray(event.data.runframe_props)
  )
}

export function isRunFrameEventMessageFromChild({
  event,
  child,
  origin,
}: {
  event: Pick<MessageEvent, "source" | "origin" | "data">
  child: Window | null | undefined
  origin: string
}) {
  return (
    Boolean(child) &&
    event.source === child &&
    event.origin === origin &&
    event.data !== null &&
    typeof event.data === "object" &&
    !Array.isArray(event.data) &&
    // Older deployments name the envelope in `type` alone.
    (event.data.runframe_type === "runframe_event" ||
      event.data.type === "runframe_event") &&
    typeof event.data.runframe_event?.type === "string" &&
    event.data.runframe_event.type.trim().length > 0
  )
}

export function isRunFrameReadyMessageFromChild({
  event,
  child,
  origin,
}: {
  event: Pick<MessageEvent, "source" | "origin" | "data">
  child: Window | null | undefined
  origin: string
}) {
  return (
    Boolean(child) &&
    event.source === child &&
    event.origin === origin &&
    event.data !== null &&
    typeof event.data === "object" &&
    !Array.isArray(event.data) &&
    event.data.runframe_type === "runframe_ready_to_receive"
  )
}
