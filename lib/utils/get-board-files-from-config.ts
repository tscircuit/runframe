import { projectConfig } from "@tscircuit/props"
import { Minimatch } from "minimatch"
import { isCircuitJsonFile } from "./file-filters"

export const getBoardFilesFromConfig = (
  files: string[],
  configContent?: string,
): string[] => {
  let configuredPatterns: string[] | undefined
  if (configContent) {
    try {
      const parsedJson = JSON.parse(configContent)
      const parsedConfig = projectConfig.parse(parsedJson)
      configuredPatterns = parsedConfig.includeBoardFiles
    } catch (error) {
      console.warn("Failed to parse tscircuit.config.json", error)
    }
  }

  const compiledRules: Array<{ matcher: Minimatch; isNegated: boolean }> = []
  let hasPositiveRule = false

  if (configuredPatterns) {
    for (const rawPattern of configuredPatterns) {
      if (!rawPattern) continue
      let isNegated = false
      let patternBody = rawPattern
      while (patternBody.startsWith("!")) {
        isNegated = !isNegated
        patternBody = patternBody.slice(1)
      }
      const normalizedPattern = patternBody
        .replace(/\\/g, "/")
        .replace(/^(?:\.\/|\/)+/, "")
      if (!normalizedPattern) continue

      if (!isNegated) {
        hasPositiveRule = true
      }
      compiledRules.push({
        matcher: new Minimatch(normalizedPattern, { dot: true }),
        isNegated,
      })
    }
  }

  const matchedFiles: string[] = []

  for (const file of files) {
    const normalizedFile = file
      .replace(/\\/g, "/")
      .replace(/^(?:\.\/|\/)+/, "")
    if (!normalizedFile) continue

    const isDefaultBoardFile =
      (normalizedFile.endsWith(".tsx") ||
        normalizedFile.endsWith(".ts") ||
        normalizedFile.endsWith(".jsx") ||
        normalizedFile.endsWith(".js") ||
        isCircuitJsonFile(normalizedFile)) &&
      !normalizedFile.endsWith(".d.ts")

    if (compiledRules.length === 0) {
      if (isDefaultBoardFile) {
        matchedFiles.push(file)
      }
      continue
    }

    let isIncluded = hasPositiveRule ? false : isDefaultBoardFile
    for (const rule of compiledRules) {
      if (rule.matcher.match(normalizedFile)) {
        isIncluded = !rule.isNegated
      }
    }

    if (isIncluded) {
      matchedFiles.push(file)
    }
  }

  return matchedFiles
}
