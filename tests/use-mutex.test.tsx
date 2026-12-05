import { expect, test } from "bun:test"
import { JSDOM } from "jsdom"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { useMutex } from "../lib/components/RunFrame/useMutex"

const createDeferred = () => {
  let resolve!: () => void
  let reject!: (error: unknown) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const mountUseMutex = async () => {
  const dom = new JSDOM('<div id="root"></div>')
  const prevWindow = globalThis.window
  const prevDocument = globalThis.document
  const prevActEnv = (globalThis as any).IS_REACT_ACT_ENVIRONMENT

  Object.defineProperty(globalThis, "window", {
    configurable: true,
    writable: true,
    value: dom.window,
  })
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    writable: true,
    value: dom.window.document,
  })
  Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", {
    configurable: true,
    writable: true,
    value: true,
  })

  let mutex!: ReturnType<typeof useMutex>
  const Harness = () => {
    mutex = useMutex()
    return null
  }

  const root = createRoot(dom.window.document.getElementById("root")!)
  await act(async () => {
    root.render(<Harness />)
  })

  const cleanup = async () => {
    await act(async () => {
      root.unmount()
    })
    dom.window.close()
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      writable: true,
      value: prevWindow,
    })
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      writable: true,
      value: prevDocument,
    })
    Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", {
      configurable: true,
      writable: true,
      value: prevActEnv,
    })
  }

  return { mutex, cleanup }
}

test("useMutex serializes 3+ overlapping calls in FIFO order without concurrent execution", async () => {
  const { mutex, cleanup } = await mountUseMutex()
  try {
    const firstGate = createDeferred()
    const secondGate = createDeferred()
    const events: string[] = []
    let activeCount = 0
    let maxActiveCount = 0

    const runFirst = mutex.runWithMutex(async () => {
      activeCount += 1
      maxActiveCount = Math.max(maxActiveCount, activeCount)
      events.push("start:1")
      await firstGate.promise
      events.push("end:1")
      activeCount -= 1
    })

    const runSecond = mutex.runWithMutex(async () => {
      activeCount += 1
      maxActiveCount = Math.max(maxActiveCount, activeCount)
      events.push("start:2")
      await secondGate.promise
      events.push("end:2")
      activeCount -= 1
    })

    const runThird = mutex.runWithMutex(async () => {
      activeCount += 1
      maxActiveCount = Math.max(maxActiveCount, activeCount)
      events.push("start:3")
      events.push("end:3")
      activeCount -= 1
    })

    await Promise.resolve()
    expect(events).toEqual(["start:1"])

    firstGate.resolve()
    await runFirst
    await Promise.resolve()
    await Promise.resolve()

    // While runSecond is still awaiting secondGate, runThird must NOT have started.
    expect(events).toEqual(["start:1", "end:1", "start:2"])
    expect(maxActiveCount).toBe(1)

    secondGate.resolve()
    await Promise.all([runSecond, runThird])

    expect(maxActiveCount).toBe(1)
    expect(events).toEqual([
      "start:1",
      "end:1",
      "start:2",
      "end:2",
      "start:3",
      "end:3",
    ])
    expect(mutex.isLocked()).toBe(false)
  } finally {
    await cleanup()
  }
})

test("useMutex cancel unblocks queued work and does not clobber the next execution's lock state", async () => {
  const { mutex, cleanup } = await mountUseMutex()
  try {
    const cancelledGate = createDeferred()
    const nextGate = createDeferred()
    let nextStarted = false

    const runCancelled = mutex.runWithMutex(async () => {
      await cancelledGate.promise
    })

    const runNext = mutex.runWithMutex(async () => {
      nextStarted = true
      await nextGate.promise
    })

    await Promise.resolve()
    expect(mutex.isLocked()).toBe(true)

    mutex.cancel()
    await Promise.resolve()
    await Promise.resolve()

    expect(nextStarted).toBe(true)
    expect(mutex.isLocked()).toBe(true)

    // Finishing the cancelled run must not clear runNext's locked state.
    cancelledGate.resolve()
    await runCancelled
    expect(mutex.isLocked()).toBe(true)

    nextGate.resolve()
    await runNext
    expect(mutex.isLocked()).toBe(false)
  } finally {
    await cleanup()
  }
})
