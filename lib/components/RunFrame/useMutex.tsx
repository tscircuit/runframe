import { useCallback, useRef } from "react"

export function useMutex() {
  const lockRef = useRef<Promise<void>>(Promise.resolve())
  const isLockedRef = useRef(false)
  const currentExecutionRef = useRef<{
    cancelled: boolean
    release: () => void
  } | null>(null)

  const runWithMutex = useCallback(
    async (fn: () => Promise<any>): Promise<void> => {
      // Reserve the tail of the FIFO queue synchronously before awaiting so
      // overlapping callers serialize behind their immediate predecessor.
      const previousLock = lockRef.current
      let releaseLock!: () => void
      const newLock = new Promise<void>((resolve) => {
        releaseLock = resolve
      })
      lockRef.current = newLock

      await previousLock

      const executionContext = { cancelled: false, release: releaseLock }
      currentExecutionRef.current = executionContext
      isLockedRef.current = true

      try {
        return await fn()
      } catch (error) {
        // If cancelled, don't propagate error
        if (!executionContext.cancelled) {
          throw error
        }
      } finally {
        if (currentExecutionRef.current === executionContext) {
          isLockedRef.current = false
          currentExecutionRef.current = null
        }
        releaseLock()
      }
    },
    [],
  )

  const cancel = useCallback(() => {
    if (currentExecutionRef.current) {
      currentExecutionRef.current.cancelled = true
      currentExecutionRef.current.release()
      currentExecutionRef.current = null
    }
    isLockedRef.current = false
  }, [])

  const isLocked = useCallback(() => isLockedRef.current, [])

  return { runWithMutex, isLocked, cancel }
}
