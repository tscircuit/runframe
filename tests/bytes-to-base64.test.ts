import { describe, expect, test } from "bun:test"
import { gunzipSync, strFromU8 } from "fflate"
import { bytesToBase64 } from "../lib/utils/bytesToBase64"
import { encodeFsMapToUrlHash } from "../lib/utils/encodeFsMapToUrlHash"

describe("bytesToBase64", () => {
  test("encodes empty and all 256 byte values accurately", () => {
    expect(bytesToBase64(new Uint8Array())).toBe("")

    const allBytes = new Uint8Array(256)
    for (let i = 0; i < 256; i++) {
      allBytes[i] = i
    }

    const encoded = bytesToBase64(allBytes)
    expect(encoded).toBe(Buffer.from(allBytes).toString("base64"))
  })

  test("encodes large buffers without overflowing the call stack", () => {
    const largeBytes = new Uint8Array(1_000_000)
    for (let i = 0; i < largeBytes.length; i++) {
      largeBytes[i] = (i * 31) & 0xff
    }

    const encoded = bytesToBase64(largeBytes)
    expect(encoded).toBe(Buffer.from(largeBytes).toString("base64"))
  })

  test("encodeFsMapToUrlHash handles large incompressible fsMaps without throwing", () => {
    // Generate pseudo-random base64 content that gzip cannot shrink below the stack arg limit
    const raw = new Uint8Array(750_000)
    let state = 0x12345678
    for (let i = 0; i < raw.length; i++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      raw[i] = state >>> 24
    }
    const fsMap = {
      "index.tsx": `export default () => <board />`,
      "asset.bin": Buffer.from(raw).toString("base64"),
    }

    const url = encodeFsMapToUrlHash(fsMap)
    const prefix = "#data:application/gzip;base64,"
    const hashIndex = url.indexOf(prefix)
    expect(hashIndex).toBeGreaterThan(-1)

    const base64 = url.slice(hashIndex + prefix.length)
    const decoded = JSON.parse(
      strFromU8(gunzipSync(new Uint8Array(Buffer.from(base64, "base64")))),
    )
    expect(decoded["index.tsx"]).toBe(fsMap["index.tsx"])
    expect(decoded["asset.bin"].length).toBe(fsMap["asset.bin"].length)
  })
})
