import type { ActiveAsyncEffect } from "./RenderStatus"
import type { ManualEditEvent, PlatformConfig } from "@tscircuit/props"
import type { CircuitJson } from "circuit-json"
import type { RenderLog } from "lib/render-logging/RenderLog"
import type { AutoroutingPhase } from "lib/autorouting"
import type {
  ExtraRunFrameTab,
  ExtraRunFrameTabId,
} from "./extra-runframe-tabs"

export interface SolverStartedEvent {
  type: "solver:started"
  solverName: string
  solverParams: unknown
  /** Exact constructor tuple emitted by newer versions of @tscircuit/core. */
  solverConstructorArgs?: readonly unknown[]
  componentName: string
}

export type TabId =
  | ExtraRunFrameTabId
  | "code"
  | "pcb"
  | "stackup"
  | "schematic"
  | "system"
  | "assembly"
  | "drawing"
  | "pinout"
  | "cad"
  | "analog_simulation"
  | "bom"
  | "circuit_json"
  | "errors"
  | "render_log"
  | "solvers"
  | "autorouting"

export interface PreviewContentProps {
  /** Shared circuit platform hooks used by preview viewers. */
  platformConfig?: PlatformConfig
  defaultToFullScreen?: boolean
  code?: string
  fsMap?: Map<string, string> | Record<string, string>
  readOnly?: boolean
  onRunClicked?: () => void
  tsxRunTriggerCount?: number
  errorMessage?: string | null
  errorStack?: string | null
  autoroutingGraphics?: any
  circuitJson: CircuitJson | null
  className?: string
  schematicSvgOptions?: {
    css?: string
    className?: string
  }
  /**
   * Show the schematic alongside simulation results. Defaults to false.
   */
  showSchematicInSimulation?: boolean
  /**
   * @deprecated Use showSchematicInSimulation with the inverse value.
   * showSchematicInSimulation takes precedence when both props are supplied.
   */
  hideSchematicInAnalogSimulation?: boolean
  showCodeTab?: boolean
  showRenderLogTab?: boolean
  codeTabContent?: React.ReactNode
  showJsonTab?: boolean
  showToggleFullScreen?: boolean
  showImportAndFormatButtons?: boolean
  headerClassName?: string
  /**
   * A record of component name to autorouting information
   */
  autoroutingLog?: Record<string, { simpleRouteJson: any }>
  /**
   * An optional left-side header, you can put a save button, a run button, or
   * a title here.
   */
  leftHeaderContent?: React.ReactNode
  /** Navigation centered in the header, with a separate row on narrow screens. */
  centerHeaderContent?: React.ReactNode
  /**
   * Default header content, shown on the right side of the header with the PCB,
   * schematic, and CAD tabs.
   */
  showRightHeaderContent?: boolean
  /**
   * Whether to show the header at all: the left content, the render status
   * and the tabs. Set to false when the host draws its own header and picks
   * the tab with `activeTab`. Defaults to true.
   */
  showHeader?: boolean
  isRunningCode?: boolean
  isStreaming?: boolean
  // manualEditsFileContent?: string
  hasCodeChangedSinceLastRun?: boolean
  // onManualEditsFileContentChange?: (newmanualEditsFileContent: string) => void

  defaultActiveTab?: TabId

  /**
   * Alias for defaultActiveTab
   */
  defaultTab?: TabId

  /**
   * The tab to show, when the host picks the tab. While set, the preview does
   * not switch tabs on its own: a switch it would have made (to the errors
   * tab after a failed run, for example) is only reported through
   * `onActiveTabChange`, and the host decides whether to follow it.
   */
  activeTab?: TabId

  /**
   * Tabs to display. Defaults to all
   */
  availableTabs?: TabId[]

  /** Additional iframe views. Duplicate or invalid descriptors are ignored. */
  extraTabs?: ExtraRunFrameTab[]

  renderLog?: RenderLog | null

  /**
   * Name of the currently running async effect from @tscircuit/core, if any
   */
  activeEffectName?: string
  activeAsyncEffects?: ActiveAsyncEffect[]

  onEditEvent?: (editEvent: ManualEditEvent) => void
  editEvents?: ManualEditEvent[]
  onPcbBoundsSelected?: (bounds: {
    minX: number
    minY: number
    maxX: number
    maxY: number
  }) => void

  onActiveTabChange?: (tab: TabId) => any

  autoRotate3dViewerDisabled?: boolean

  showSchematicDebugGrid?: boolean
  onChangeShowSchematicDebugGrid?: (show: boolean) => void

  showSchematicPorts?: boolean
  onChangeShowSchematicPorts?: (show: boolean) => void

  onReportAutoroutingLog?: (
    name: string,
    data: { simpleRouteJson: any },
  ) => void

  /**
   * Enable selecting older @tscircuit/eval versions
   */
  allowSelectingVersion?: boolean

  /**
   * Whether to show the file menu
   */
  showFileMenu?: boolean

  /**
   * Whether the preview is being embedded in a web page
   */
  isWebEmbedded?: boolean

  /**
   * Whether the preview is running in the tscircuit CLI surface.
   */
  isCli?: boolean

  /**
   * Project name to use for exports
   */
  projectName?: string

  /**
   * Callback to rerun render with debug options
   */
  onRerunWithDebug?: (debugOption: string) => void

  /**
   * List of solver started events tracked during circuit rendering
   */
  solverEvents?: SolverStartedEvent[]

  /** Captured routing inputs and outputs for the current circuit render. */
  autoroutingPhases?: AutoroutingPhase[]
}
