export const DYNAMIC_FILE_EXTENSIONS = [
  ".tsx",
  ".ts",
  ".jsx",
  ".js",
  ".mjs",
  ".json",
  ".kicad_pcb",
  ".kicad_sym",
  ".kicad_sch",
  ".kicad_prl",
  ".kicad_pro",
]

export const isDynamicFilePath = (filePath: string) => {
  const withoutQueryOrHash = filePath.trim().split(/[?#]/, 1)[0] ?? ""
  const baseName =
    withoutQueryOrHash.replaceAll("\\", "/").split("/").pop()?.toLowerCase() ??
    ""
  return DYNAMIC_FILE_EXTENSIONS.some(
    (ext) => baseName.endsWith(ext) && baseName.length > ext.length,
  )
}
