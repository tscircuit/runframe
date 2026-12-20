const splitFileExtension = (filePath: string) => {
  const lastSlash = Math.max(
    filePath.lastIndexOf("/"),
    filePath.lastIndexOf("\\"),
  )
  const dotIndex = filePath.lastIndexOf(".")
  if (dotIndex > lastSlash + 1) {
    return {
      base: filePath.substring(0, dotIndex),
      ext: filePath.substring(dotIndex),
    }
  }
  return { base: filePath, ext: "" }
}

export function naturalSort(a: string, b: string): number {
  const partA = splitFileExtension(a)
  const partB = splitFileExtension(b)
  const lowerBaseA = partA.base.toLowerCase()
  const lowerBaseB = partB.base.toLowerCase()

  // This ensures "Foo" comes before "Foo_bar" (both with same extension)
  if (
    lowerBaseA !== lowerBaseB &&
    partA.ext.toLowerCase() === partB.ext.toLowerCase()
  ) {
    if (lowerBaseA.startsWith(lowerBaseB)) {
      return 1
    }
    if (lowerBaseB.startsWith(lowerBaseA)) {
      return -1
    }
  }

  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })
}
