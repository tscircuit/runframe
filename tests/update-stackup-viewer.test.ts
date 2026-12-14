import { expect, test } from "bun:test"
import { getStackupViewerTarballUrl } from "../scripts/update-stackup-viewer"

test("resolves the published stackup viewer to a versioned CDN tarball", async () => {
  const urls: string[] = []
  const url = await getStackupViewerTarballUrl(async (url) => {
    urls.push(url)
    return Response.json({
      name: "@tscircuit/pcb-stackup-viewer",
      version: "0.0.2",
    })
  })
  expect(urls).toEqual([
    "https://jscdn.tscircuit.com/@tscircuit/pcb-stackup-viewer/latest/package.json",
  ])
  expect(url).toBe(
    "https://jscdn.tscircuit.com/@tscircuit/pcb-stackup-viewer/0.0.2.tgz",
  )
})

test("a missing release fails before changing dependencies", async () => {
  await expect(
    getStackupViewerTarballUrl(async () => new Response(null, { status: 404 })),
  ).rejects.toThrow("HTTP 404")
})

test("uses the exact release sent by the publishing workflow", async () => {
  const urls: string[] = []
  const url = await getStackupViewerTarballUrl(async (url) => {
    urls.push(url)
    return Response.json({
      name: "@tscircuit/pcb-stackup-viewer",
      version: "0.0.3",
    })
  }, "0.0.3")
  expect(urls[0]).toEndWith("/0.0.3/package.json")
  expect(url).toEndWith("/0.0.3.tgz")
  await expect(
    getStackupViewerTarballUrl(
      async () =>
        Response.json({
          name: "@tscircuit/pcb-stackup-viewer",
          version: "0.0.2",
        }),
      "0.0.3",
    ),
  ).rejects.toThrow("Invalid published stackup viewer metadata")
})

test("rejects an invalid requested version before fetching", async () => {
  let fetched = false
  await expect(
    getStackupViewerTarballUrl(async () => {
      fetched = true
      return Response.json({})
    }, "../../another-package"),
  ).rejects.toThrow("Invalid stackup viewer version")
  expect(fetched).toBe(false)
})

test("rejects metadata for another package or an invalid version", async () => {
  for (const metadata of [
    { name: "another-package", version: "0.0.2" },
    { name: "@tscircuit/pcb-stackup-viewer", version: "latest" },
    { name: "@tscircuit/pcb-stackup-viewer", version: "../../another-package" },
    { name: "@tscircuit/pcb-stackup-viewer" },
  ]) {
    await expect(
      getStackupViewerTarballUrl(async () => Response.json(metadata)),
    ).rejects.toThrow("Invalid published stackup viewer metadata")
  }
})
