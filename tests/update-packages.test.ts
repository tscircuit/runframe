import { expect, test } from "bun:test"
import { join } from "node:path"
import {
  type PackageManifest,
  getPeerRequirements,
  parsePackageNames,
  repairPeerDependencies,
  runPackageUpdate,
  selectCompatibleVersion,
} from "../scripts/update-packages"

test("3d-viewer update repairs @tscircuit/core and then @tscircuit/props without touching compatible packages", async () => {
  const manifests: Record<string, PackageManifest> = {
    "@tscircuit/3d-viewer": {
      version: "0.0.643",
      peerDependencies: { "@tscircuit/core": ">=0.0.2234" },
    },
    "@tscircuit/core": { version: "0.0.1911" },
    "@tscircuit/props": { version: "0.0.702" },
    "@tscircuit/eval": {
      version: "0.0.1706",
      peerDependencies: { "@tscircuit/core": ">=0.0.1906" },
    },
  }
  const installs: string[] = []
  let writtenSummary: { path: string; content: string } | undefined

  const summary = await runPackageUpdate({
    packageNamesInput: "@tscircuit/3d-viewer",
    summaryPath: "/tmp/summary.md",
    readRoot: async () => ({
      dependencies: {
        "@tscircuit/core": "^0.0.1911",
        "@tscircuit/eval": "0.0.1706",
      },
      devDependencies: {
        "@tscircuit/3d-viewer": "^0.0.642",
        "@tscircuit/props": "^0.0.702",
      },
    }),
    readInstalled: async (name) => manifests[name],
    getVersions: async (name) =>
      name === "@tscircuit/core"
        ? ["0.0.2292", "0.0.2234", "0.0.2233"]
        : ["0.0.721", "0.0.714", "0.0.713"],
    updateLatest: async (names) => {
      expect(names).toEqual(["@tscircuit/3d-viewer"])
    },
    installVersion: async (name, version) => {
      installs.push(`${name}@${version}`)
      manifests[name] = {
        version,
        ...(name === "@tscircuit/core"
          ? {
              peerDependencies: { "@tscircuit/props": "*" },
              devDependencies: { "@tscircuit/props": "^0.0.714" },
            }
          : {}),
      }
    },
    writeSummary: async (path, content) => {
      writtenSummary = { path, content }
    },
  })

  expect(installs).toEqual([
    "@tscircuit/core@0.0.2234",
    "@tscircuit/props@0.0.714",
  ])
  expect(summary).toContain("Updated requested packages: @tscircuit/3d-viewer.")
  expect(summary).toContain(
    "- @tscircuit/core: 0.0.1911 → 0.0.2234 (@tscircuit/3d-viewer: >=0.0.2234; @tscircuit/eval: >=0.0.1906)",
  )
  expect(summary).toContain(
    "- @tscircuit/props: 0.0.702 → 0.0.714 (@tscircuit/core: >=0.0.714)",
  )
  expect(writtenSummary).toEqual({
    path: "/tmp/summary.md",
    content: summary,
  })
})

test("keeps compatible dependencies untouched and ignores absent optional peers", async () => {
  const changes = await repairPeerDependencies({
    readRoot: async () => ({
      dependencies: { "@tscircuit/core": "^0.0.2234" },
    }),
    readInstalled: async () => ({
      version: "0.0.2234",
      peerDependencies: { "@tscircuit/props": "*", react: "19.1.0" },
      devDependencies: { "@tscircuit/props": "^0.0.714" },
    }),
    getVersions: async () => {
      throw new Error("Unexpected registry lookup")
    },
    install: async () => {
      throw new Error("Unexpected install")
    },
  })

  expect(changes).toEqual([])
})

test("selects the smallest stable version satisfying every direct consumer", () => {
  expect(
    selectCompatibleVersion(
      ["0.0.715-beta.1", "0.0.714", "0.0.716", "0.0.715"],
      [
        { source: "@tscircuit/3d-viewer", range: ">=0.0.714" },
        { source: "@tscircuit/core", range: ">=0.0.715" },
      ],
    ),
  ).toBe("0.0.715")

  expect(() =>
    selectCompatibleVersion(
      ["0.0.714", "0.0.715"],
      [
        { source: "@tscircuit/3d-viewer", range: ">=0.0.715" },
        { source: "@tscircuit/core", range: "0.0.714" },
      ],
    ),
  ).toThrow("No compatible stable version")
})

test("derives @tscircuit/props floor from wildcard peer devDependencies while preserving explicit ranges", () => {
  expect(
    getPeerRequirements({
      peerDependencies: { "@tscircuit/props": "*" },
      devDependencies: { "@tscircuit/props": "^0.0.714" },
    })["@tscircuit/props"],
  ).toBe(">=0.0.714")

  expect(
    getPeerRequirements({
      peerDependencies: { "@tscircuit/props": ">=0.0.720" },
      devDependencies: { "@tscircuit/props": "^0.0.714" },
    })["@tscircuit/props"],
  ).toBe(">=0.0.720")
})

test("parses comma-separated package names and rejects flags, versions, paths, or non-direct packages", async () => {
  expect(
    parsePackageNames(" @tscircuit/core, @tscircuit/core, circuit-json "),
  ).toEqual(["@tscircuit/core", "circuit-json"])

  for (const invalid of [
    "",
    "--force",
    "../package",
    "@tscircuit/core@latest",
  ]) {
    expect(() => parsePackageNames(invalid)).toThrow()
  }

  await expect(
    runPackageUpdate({
      packageNamesInput: "@tscircuit/not-installed",
      readRoot: async () => ({
        dependencies: { "@tscircuit/core": "^0.0.2293" },
      }),
      readInstalled: async () => undefined,
      getVersions: async () => [],
      updateLatest: async () => {},
      installVersion: async () => {},
    }),
  ).rejects.toThrow(
    "Requested package is not a direct dependency: @tscircuit/not-installed",
  )
})

test("refuses to downgrade an installed @tscircuit dependency", async () => {
  await expect(
    repairPeerDependencies({
      readRoot: async () => ({
        dependencies: {
          "@tscircuit/core": "0.0.2234",
          "@tscircuit/3d-viewer": "0.0.643",
        },
      }),
      readInstalled: async (name) =>
        name === "@tscircuit/core"
          ? { version: "0.0.2234" }
          : {
              version: "0.0.643",
              peerDependencies: { "@tscircuit/core": "0.0.1911" },
            },
      getVersions: async () => ["0.0.1911", "0.0.2234"],
      install: async () => {
        throw new Error("Must not install a downgrade")
      },
    }),
  ).rejects.toThrow("would downgrade")
})

test("current runframe direct @tscircuit/* dependency set satisfies all peer requirements", async () => {
  const repoRoot = join(import.meta.dir, "..")
  const changes = await repairPeerDependencies({
    readRoot: () =>
      Bun.file(
        join(repoRoot, "package.json"),
      ).json() as Promise<PackageManifest>,
    readInstalled: async (name) => {
      const file = Bun.file(
        join(repoRoot, "node_modules", name, "package.json"),
      )
      if (!(await file.exists())) return undefined
      return file.json() as Promise<PackageManifest>
    },
    getVersions: async (name) => {
      throw new Error(
        `Unexpected incompatibility requiring registry lookup for ${name}`,
      )
    },
    install: async (name, version) => {
      throw new Error(`Unexpected repair install ${name}@${version}`)
    },
  })

  expect(changes).toEqual([])
})
