export const getFilePickerDisplayName = (filename: string) => {
  const normalized = filename.replaceAll("\\", "/").replace(/\/+$/, "")
  const basename = normalized.split("/").pop() || ""

  if (basename.endsWith(".py.tsx")) {
    return basename.slice(0, -".tsx".length)
  }

  return basename
}
