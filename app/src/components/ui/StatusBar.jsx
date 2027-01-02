import {
  isSyncedWithDisk,
  useDiagramStore,
  stripExt,
} from "../../stores/diagramStore";
import { applyGraphEdit } from "../../pipeline/applyGraphEdit";
import { changeDiagramType } from "../../pipeline/changeDiagramType";
import { C4_KINDS } from "../../domain/c4";
import { DIAGRAM_TYPES } from "../../domain/diagramTypes";
import { REEF_VERSION } from "../../domain/reefVersion";
import {
  engineNameFor,
  layoutEnginesOf,
  withPickedEngine,
} from "../../domain/layout";
import { SUBGRAPH_DIRECTIONS } from "../../editing/subgraphEdits";
import { useConfigStore } from "../../stores/configStore";
import { Dropdown } from "./Dropdown";
import { SyncStatus } from "./SyncStatus";

// Diagram types a user can switch to, by name. The ones without starter text can't be picked yet.
const DIAGRAM_TYPE_OPTIONS = DIAGRAM_TYPES.map(({ type, starter }) => ({
  value: type,
  label: type,
  disabled: !starter,
})).toSorted((a, b) => a.label.localeCompare(b.label));

// Kinds of C4 diagram a user can switch to.
const C4_KIND_OPTIONS = C4_KINDS.map(({ kind, name }) => ({
  value: kind,
  label: name,
}));

// Directions a C4 diagram can flow in. A diagram without one flows from top to bottom.
const C4_DIRECTION_OPTIONS = SUBGRAPH_DIRECTIONS.map(({ direction, name }) => ({
  value: direction,
  label: direction ? name : "Default direction",
}));

// Tells why a layout engine that runs outside the browser can't be picked.
const NO_PROGRAM = "This Reef was built without TALA";

/**
 * Layout engines a user can switch to
 *
 * @param {Object|null} graph Graph model (if any) to lay out
 * @param {string[]} programs Names of the engines outside the browser that can be used
 * @returns {{value: string, label: string, disabled?: boolean, title?: string}[]}
 */
function layoutOptions(graph, programs) {
  return layoutEnginesOf(graph).map(({ name, label }) => {
    const isMissing = name === "tala" && !programs.includes(name);
    return {
      value: name,
      label,
      disabled: isMissing,
      title: isMissing ? NO_PROGRAM : undefined,
    };
  });
}

/**
 * Bar at the bottom of the app with details of the active diagram
 *
 * Shows whether the diagram is synced with disk, the layout engine, the diagram type (if it has one), the kind of a
 * C4 diagram, the diagram name, and the version of Reef at the end. A note shows while a layout is being made outside
 * the browser.
 *
 * @returns {JSX.Element}
 */
export function StatusBar() {
  const activeTab = useDiagramStore((state) => state.activeTab);
  const diagram = useDiagramStore((state) => state.diagrams[state.activeTab]);
  const layoutEngines = useConfigStore((state) => state.layoutEngines);
  const setLayoutEngines = useConfigStore((state) => state.setLayoutEngines);
  const layoutPrograms = useConfigStore((state) => state.layoutPrograms);
  const isLayingOut = useDiagramStore((state) => state.runningLayouts > 0);

  const selectedView = diagram?.review?.preview ?? diagram?.view;
  const views = diagram?.review?.views ?? diagram?.views;
  const version = (
    <span className="statusbar-version">Reef {REEF_VERSION}</span>
  );

  if (!activeTab || !diagram) {
    return <footer className="statusbar">{version}</footer>;
  }

  return (
    <footer className="statusbar">
      <SyncStatus
        isSyncedWithDisk={isSyncedWithDisk(diagram)}
        isUnderReview={!!diagram.review}
      />
      <span className="statusbar-sep">·</span>
      <Dropdown
        value={engineNameFor(diagram.graph, layoutEngines)}
        options={layoutOptions(diagram.graph, layoutPrograms)}
        onChange={(name) =>
          setLayoutEngines(withPickedEngine(layoutEngines, diagram.graph, name))
        }
      />
      {isLayingOut && (
        <span className="statusbar-layout" role="status">
          Laying out…
        </span>
      )}
      {/* A diagram without a diagram type picks one in the diagram selector. */}
      {diagram.type && !diagram.document?.can.views && (
        <>
          <span className="statusbar-sep">·</span>
          <Dropdown
            value={diagram.type}
            options={DIAGRAM_TYPE_OPTIONS}
            onChange={(type) => changeDiagramType(activeTab, type)}
          />
        </>
      )}
      {diagram.type === "C4" && diagram.graph?.c4Kind && (
        <>
          <span className="statusbar-sep">·</span>
          <Dropdown
            value={diagram.graph.c4Kind}
            options={C4_KIND_OPTIONS}
            onChange={(c4Kind) =>
              applyGraphEdit(activeTab, { kind: "setC4Kind", c4Kind })
            }
          />
          <span className="statusbar-sep">·</span>
          <Dropdown
            value={diagram.graph.direction ?? null}
            options={C4_DIRECTION_OPTIONS}
            onChange={(direction) =>
              applyGraphEdit(activeTab, { kind: "setC4Direction", direction })
            }
          />
        </>
      )}
      <span className="statusbar-sep">·</span>
      <span>
        {diagram.document?.can.views
          ? (views?.find((view) => view.id === selectedView)?.title ??
            selectedView)
          : stripExt(activeTab)}
      </span>
      {!!diagram.diagnostics?.length && (
        <details className="diagnostics">
          <summary>{diagram.diagnostics.length} problems</summary>
          {diagram.diagnostics.map((d, i) => (
            <p key={i}>
              {d.path}:{d.line} {d.message}
            </p>
          ))}
        </details>
      )}
      {version}
    </footer>
  );
}
