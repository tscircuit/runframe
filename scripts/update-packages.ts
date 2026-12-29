import { join } from "node:path"

export type PackageManifest = {
  version?: string
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
}

export type PeerRequirement = {
  source: string
  range: string
}

const MAX_REPAIR_ROUNDS = 20
const VALID_PACKAGE_NAME_REGEX =
  /^(@[a-z0-9][a-z0-9_.-]*\/)?[a-z0-9][a-z0-9_.-]*$/

export function getPeerRequirements(
  manifest: PackageManifest,
): Record<string, string> {
  const peers = { ...manifest.peerDependencies }
  // Core's wildcard props peer omits its runtime API floor (e.g. props exports
  // introduced alongside newer core builds). Use core's tested devDependency
  // props version as a minimum floor until upstream narrows the peer range.
  if (peers["@tscircuit/props"] === "*") {
    const testedProps = manifest.devDependencies?.["@tscircuit/props"]
    const match = testedProps?.match(/^[~^]?(\d+\.\d+\.\d+)$/)
    if (match) {
      peers["@tscircuit/props"] = `>=${match[1]}`
    }
  }
  return peers
}

export function selectCompatibleVersion(
  versions: string[],
  requirements: PeerRequirement[],
): string {
  const compatible = versions
    .filter(
      (candidate) =>
        /^\d+\.\d+\.\d+$/.test(candidate) &&
        requirements.every(({ range }) =>
          Bun.semver.satisfies(candidate, range),
        ),
    )
    .sort(Bun.semver.order)[0]

  if (!compatible) {
    throw new Error(
      `No compatible stable version: ${requirements
        .map(({ source, range }) => `${source} requires ${range}`)
        .join(", ")}`,
    )
  }

  return compatible
}

export async function repairPeerDependencies(options: {
  readRoot: () => Promise<PackageManifest>
  readInstalled: (name: string) => Promise<PackageManifest | undefined>
  getVersions: (name: string) => Promise<string[]>
  install: (name: string, version: string) => Promise<void>
}): Promise<string[]> {
  const summary: string[] = []

  // Re-read manifests after each repair: upgrading @tscircuit/core can
  // introduce a newer @tscircuit/props floor on the next pass.
  for (let round = 0; round < MAX_REPAIR_ROUNDS; round++) {
    const root = await options.readRoot()
    const directDependencies = {
      ...root.devDependencies,
      ...root.dependencies,
    }
    const installedEntries = await Promise.all(
      Object.keys(directDependencies).map(
        async (name) => [name, await options.readInstalled(name)] as const,
      ),
    )

    const requirementsByPackage = new Map<string, PeerRequirement[]>()
    for (const [source, manifest] of installedEntries) {
      if (!manifest) continue
      for (const [peerName, range] of Object.entries(
        getPeerRequirements(manifest),
      )) {
        // Only repair first-party @tscircuit/* packages already present as
        // direct dependencies of this repository.
        if (
          !(peerName in directDependencies) ||
          !peerName.startsWith("@tscircuit/")
        ) {
          continue
        }
        const existing = requirementsByPackage.get(peerName) ?? []
        existing.push({ source, range })
        requirementsByPackage.set(peerName, existing)
      }
    }

    let repairedInRound = false
    for (const [packageName, constraints] of requirementsByPackage) {
      const currentVersion = installedEntries.find(
        ([installedName]) => installedName === packageName,
      )?.[1]?.version
      if (!currentVersion) {
        throw new Error(`Missing installed version for ${packageName}`)
      }
      if (
        constraints.every(({ range }) =>
          Bun.semver.satisfies(currentVersion, range),
        )
      ) {
        continue
      }

      const targetVersion = selectCompatibleVersion(
        await options.getVersions(packageName),
        constraints,
      )
      if (Bun.semver.order(targetVersion, currentVersion) < 0) {
        throw new Error(
          `Repairing ${packageName} would downgrade ${currentVersion} to ${targetVersion}; resolve the conflicting requirements manually`,
        )
      }

      summary.push(
        `- ${packageName}: ${currentVersion} → ${targetVersion} (${constraints
          .map(({ source, range }) => `${source}: ${range}`)
          .join("; ")})`,
      )
      await options.install(packageName, targetVersion)
      repairedInRound = true
      break
    }

    if (!repairedInRound) {
      return summary
    }
  }

  throw new Error(
    `Dependency compatibility repair did not converge after ${MAX_REPAIR_ROUNDS} updates`,
  )
}

export function parsePackageNames(input: string): string[] {
  const names = [
    ...new Set(
      input
        .split(",")
        .map((name) => name.trim())
        .filter(Boolean),
    ),
  ]

  if (
    names.length === 0 ||
    names.some((name) => !VALID_PACKAGE_NAME_REGEX.test(name))
  ) {
    throw new Error(
      "Provide comma-separated package names, without versions or flags",
    )
  }

  return names
}

export async function runPackageUpdate(options: {
  packageNamesInput: string
  summaryPath?: string
  readRoot: () => Promise<PackageManifest>
  readInstalled: (name: string) => Promise<PackageManifest | undefined>
  getVersions: (name: string) => Promise<string[]>
  updateLatest: (names: string[]) => Promise<void>
  installVersion: (name: string, version: string) => Promise<void>
  writeSummary?: (path: string, content: string) => Promise<unknown>
}): Promise<string> {
  const requested = parsePackageNames(options.packageNamesInput)
  const root = await options.readRoot()
  for (const name of requested) {
    if (!root.dependencies?.[name] && !root.devDependencies?.[name]) {
      throw new Error(`Requested package is not a direct dependency: ${name}`)
    }
  }

  await options.updateLatest(requested)
  const changes = await repairPeerDependencies({
    readRoot: options.readRoot,
    readInstalled: options.readInstalled,
    getVersions: options.getVersions,
    install: options.installVersion,
  })

  const summaryLines = [
    `Updated requested packages: ${requested.join(", ")}.`,
    ...(changes.length > 0 ? ["", ...changes] : []),
    "",
    "Validated with Bun tests, TypeScript, and the full build before opening this PR.",
  ]
  const summary = summaryLines.join("\n")

  if (options.summaryPath) {
    const write =
      options.writeSummary ?? ((path, content) => Bun.write(path, content))
    await write(options.summaryPath, summary)
  }

  return summary
}

if (import.meta.main) {
  const repoRoot = join(import.meta.dir, "..")
  const rootManifestPath = join(repoRoot, "package.json")

  const runBun = async (args: string[]) => {
    const child = Bun.spawn([process.execPath, ...args], {
      cwd: repoRoot,
      stdout: "inherit",
      stderr: "inherit",
    })
    if ((await child.exited) !== 0) {
      throw new Error(`bun ${args.join(" ")} failed`)
    }
  }

  await runPackageUpdate({
    packageNamesInput: process.env.PACKAGE_NAMES ?? "",
    summaryPath: process.env.UPDATE_SUMMARY_PATH,
    readRoot: () =>
      Bun.file(rootManifestPath).json() as Promise<PackageManifest>,
    readInstalled: async (name) => {
      const manifestFile = Bun.file(
        join(repoRoot, "node_modules", name, "package.json"),
      )
      if (!(await manifestFile.exists())) return undefined
      return manifestFile.json() as Promise<PackageManifest>
    },
    getVersions: async (name) => {
      const response = await fetch(
        `https://registry.npmjs.org/${encodeURIComponent(name)}`,
        {
          headers: { "Cache-Control": "no-cache" },
        },
      )
      if (!response.ok) {
        throw new Error(
          `Registry lookup for ${name} failed: ${response.status}`,
        )
      }
      const metadata = (await response.json()) as {
        versions: Record<string, unknown>
      }
      return Object.keys(metadata.versions)
    },
    updateLatest: (names) =>
      runBun(["update", "--latest", "--no-cache", ...names]),
    installVersion: (name, version) =>
      runBun(["update", "--no-cache", `${name}@${version}`]),
  })
}
