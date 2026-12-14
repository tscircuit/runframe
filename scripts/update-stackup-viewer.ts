const packageName = "@tscircuit/pcb-stackup-viewer"
const packageUrl = `https://jscdn.tscircuit.com/${packageName}`

/** Resolve the published version before replacing the temporary GitHub pin. */
export async function getStackupViewerTarballUrl(
  fetchMetadata: (url: string) => Promise<Response> = fetch,
  version = "latest",
): Promise<string> {
  const isVersion = (value: string) =>
    /^\d+\.\d+\.\d+(?:-[\da-zA-Z.-]+)?$/.test(value)
  if (version !== "latest" && !isVersion(version)) {
    throw new Error("Invalid stackup viewer version")
  }
  const response = await fetchMetadata(`${packageUrl}/${version}/package.json`)
  if (!response.ok) {
    throw new Error(`Stackup viewer metadata returned HTTP ${response.status}`)
  }
  const metadata = await response.json()
  if (
    metadata.name !== packageName ||
    typeof metadata.version !== "string" ||
    !isVersion(metadata.version) ||
    (version !== "latest" && metadata.version !== version)
  ) {
    throw new Error("Invalid published stackup viewer metadata")
  }
  return `${packageUrl}/${metadata.version}.tgz`
}

if (import.meta.main) {
  const url = await getStackupViewerTarballUrl(
    fetch,
    process.env.STACKUP_VIEWER_VERSION || "latest",
  )
  const update = Bun.spawn(["bun", "add", `${packageName}@${url}`], {
    cwd: `${import.meta.dir}/..`,
    stdout: "inherit",
    stderr: "inherit",
  })
  process.exit(await update.exited)
}
