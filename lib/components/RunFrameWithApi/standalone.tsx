import { createRoot } from "react-dom/client"
import { RunFrameWithApi } from "./RunFrameWithApi"
import { RunFrameForCli } from "../RunFrameForCli/RunFrameForCli"
import { RunFrame } from "../RunFrame/RunFrame"
import { RunFrameInIframe } from "../RunFrameInIframe/RunFrameInIframe"
import { RunFrameStaticBuildViewer } from "../RunFrameStaticBuildViewer/RunFrameStaticBuildViewer"
import type { CircuitJsonFileReference } from "../RunFrameStaticBuildViewer/RunFrameStaticBuildViewer"
import type { ComponentProps } from "react"
import type { TabId } from "../CircuitJsonPreview/PreviewContentProps"
import { useExtraRunFrameTabsFromWindow } from "../../hooks/use-extra-runframe-tabs-from-window"

declare global {
  interface Window {
    TSCIRCUIT_USE_RUNFRAME_FOR_CLI?: boolean
    /**
     * Set by a page that loads this bundle inside an iframe and drives it from
     * the parent window, the way runframe.tscircuit.com/iframe.html is driven.
     */
    TSCIRCUIT_USE_RUNFRAME_PROPS_FROM_PARENT?: boolean
    TSCIRCUIT_RUNFRAME_STATIC_FILE_LIST?: CircuitJsonFileReference[]
    TSCIRCUIT_DEFAULT_MAIN_COMPONENT_PATH?: string
    TSCIRCUIT_PACKAGE_NAME?: string
  }
}

const ensureDocumentReady = (): Promise<void> => {
  return new Promise((resolve) => {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => resolve())
    } else {
      resolve()
    }
  })
}

const parseTabFromHash = (): TabId => {
  const hash = window.location.hash.slice(1)
  const params = new URLSearchParams(hash)
  const tab = params.get("tab")?.toLowerCase()?.trim()
  if (!tab) return "pcb"
  if (["pcb", "schematic", "cad", "stackup"].includes(tab)) return tab as TabId
  return "pcb" as TabId
}

const ensureRoot = () => {
  const existing = document.getElementById("root")
  if (existing) return existing
  const el = document.createElement("div")
  el.id = "root"
  el.style.height = "100vh"
  document.body.appendChild(el)
  return el
}

const loadScriptsAsFsMap = async () => {
  const scripts = Array.from(
    document.querySelectorAll<HTMLScriptElement>(
      "script[type='tscircuit-tsx']",
    ),
  )
  const fsMap = new Map<string, string>()
  await Promise.all(
    scripts.map(async (script, idx) => {
      const path =
        script.dataset.path ||
        script.getAttribute("data-file-path") ||
        `script${idx ? idx + 1 : ""}.tsx`

      if (script.src) {
        const response = await fetch(script.src)
        const text = await response.text()
        fsMap.set(path, text)
      } else {
        fsMap.set(path, script.textContent || "")
      }
    }),
  )
  return { fsMap }
}

// This variable is dynamically modified inside build scripts in the "tscircuit"
// repo to inject the latest CDN URL for the webworker blob
const INJECT_TSCIRCUIT_EVAL_WEB_WORKER_BLOB_URL =
  "<--INJECT_TSCIRCUIT_EVAL_WEB_WORKER_BLOB_URL-->"
const INJECT_ENABLE_FETCH_PROXY = "<--INJECT_ENABLE_FETCH_PROXY-->"
const runframeStandaloneProps: ComponentProps<typeof RunFrameWithApi> = {
  evalWebWorkerBlobUrl: INJECT_TSCIRCUIT_EVAL_WEB_WORKER_BLOB_URL.includes(
    "<--",
  )
    ? undefined
    : INJECT_TSCIRCUIT_EVAL_WEB_WORKER_BLOB_URL,
  enableFetchProxy: INJECT_ENABLE_FETCH_PROXY.includes("<--")
    ? undefined
    : true,
}
function StandaloneApp({
  staticFileList,
  defaultMainComponentPath,
  projectName,
  isCli,
  usePropsFromParent,
  fsMap,
}: {
  staticFileList?: CircuitJsonFileReference[]
  defaultMainComponentPath?: string
  projectName?: string
  isCli?: boolean
  usePropsFromParent?: boolean
  fsMap: Map<string, string>
}) {
  const extraTabs = useExtraRunFrameTabsFromWindow()
  if (usePropsFromParent) {
    return (
      <RunFrameInIframe
        defaultProps={{ ...runframeStandaloneProps, extraTabs }}
      />
    )
  }
  if (Array.isArray(staticFileList)) {
    return (
      <RunFrameStaticBuildViewer
        files={staticFileList}
        initialCircuitPath={defaultMainComponentPath}
        tabSelected={parseTabFromHash()}
        projectName={projectName}
        extraTabs={extraTabs}
      />
    )
  }
  if (isCli)
    return <RunFrameForCli {...runframeStandaloneProps} extraTabs={extraTabs} />
  if (fsMap.size > 0)
    return (
      <RunFrame
        {...runframeStandaloneProps}
        fsMap={fsMap}
        extraTabs={extraTabs}
      />
    )
  return <RunFrameWithApi {...runframeStandaloneProps} extraTabs={extraTabs} />
}
;(async () => {
  await ensureDocumentReady()

  const root = createRoot(ensureRoot())

  const staticFileList = window.TSCIRCUIT_RUNFRAME_STATIC_FILE_LIST
  const defaultMainComponentPath = window.TSCIRCUIT_DEFAULT_MAIN_COMPONENT_PATH
  const projectName = window.TSCIRCUIT_PACKAGE_NAME
  const isCli = window.TSCIRCUIT_USE_RUNFRAME_FOR_CLI
  const usePropsFromParent = window.TSCIRCUIT_USE_RUNFRAME_PROPS_FROM_PARENT
  const { fsMap } =
    !Array.isArray(staticFileList) && !isCli && !usePropsFromParent
      ? await loadScriptsAsFsMap()
      : { fsMap: new Map<string, string>() }

  root.render(
    <StandaloneApp
      staticFileList={staticFileList}
      defaultMainComponentPath={defaultMainComponentPath}
      projectName={projectName}
      isCli={isCli}
      usePropsFromParent={usePropsFromParent}
      fsMap={fsMap}
    />,
  )
})()
