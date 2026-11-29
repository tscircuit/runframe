import { describe, expect, test } from "bun:test"

import { getBoardFilesFromConfig } from "../lib/utils/get-board-files-from-config"

const stringifyConfig = (config: unknown) => JSON.stringify(config, null, 2)

describe("getBoardFilesFromConfig", () => {
  test("returns files matching includeBoardFiles globs", () => {
    const files = [
      "src/boards/main.board.tsx",
      "src/boards/helper.ts",
      "src/.hidden/secret.board.tsx",
    ]

    const config = stringifyConfig({
      includeBoardFiles: ["**/*.board.tsx", "**/.hidden/*.board.tsx"],
    })

    expect(getBoardFilesFromConfig(files, config)).toEqual([
      "src/boards/main.board.tsx",
      "src/.hidden/secret.board.tsx",
    ])
  })

  test("falls back to default file extensions when config is missing", () => {
    const files = [
      "src/board.tsx",
      "src/board-helper.d.ts",
      "src/board.js",
      "src/board.txt",
    ]

    expect(getBoardFilesFromConfig(files)).toEqual([
      "src/board.tsx",
      "src/board.js",
    ])
  })

  test("applies negated includeBoardFiles globs without matching unrelated files", () => {
    const files = [
      "src/main.board.tsx",
      "src/main.board.test.tsx",
      "package.json",
      "README.md",
    ]

    const config = stringifyConfig({
      includeBoardFiles: ["**/*.tsx", "!**/*.test.tsx"],
    })

    expect(getBoardFilesFromConfig(files, config)).toEqual([
      "src/main.board.tsx",
    ])
  })

  test("supports negated-only globs against default board files and normalizes relative prefixes", () => {
    const files = [
      "./src/main.tsx",
      "./src/main.test.tsx",
      "examples/demo.tsx",
      "src/types.d.ts",
      "package.json",
    ]

    const config = stringifyConfig({
      includeBoardFiles: ["!./**/*.test.tsx", "!examples/**"],
    })

    expect(getBoardFilesFromConfig(files, config)).toEqual(["./src/main.tsx"])
  })
})
