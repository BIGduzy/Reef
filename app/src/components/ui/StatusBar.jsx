import {
  isSyncedWithDisk,
  useDiagramStore,
  stripExt,
} from "../../stores/diagramStore";
import { applyAllSources } from "../../pipeline/applySource";
import { changeDiagramType } from "../../pipeline/changeDiagramType";
import { DIAGRAM_TYPES } from "../../domain/diagramTypes";
import { REEF_VERSION } from "../../domain/reefVersion";
import { layoutEnginesFor } from "../../domain/layout";
import { useConfigStore } from "../../stores/configStore";
import { Dropdown } from "./Dropdown";
import { SyncStatus } from "./SyncStatus";

// Diagram types a user can switch to, by name. The ones without starter text can't be picked yet.
const DIAGRAM_TYPE_OPTIONS = DIAGRAM_TYPES.map(({ type, starter }) => ({
  value: type,
  label: type,
  disabled: !starter,
})).toSorted((a, b) => a.label.localeCompare(b.label));

// Layout engines a user can switch to. The disabled ones aren't supported.
const LAYOUT_OPTIONS = [
  { value: "dagre", label: "Dagre" },
  { value: "d2", label: "D2", disabled: true },
];

/**
 * Bar at the bottom of the app with details of the active diagram
 *
 * Shows whether the diagram is synced with disk, the layout engine, the diagram type (if it has one) and the
 * diagram name, and the version of Reef at the end. Changing the layout engine lays out every diagram again.
 *
 * @returns {JSX.Element}
 */
export function StatusBar() {
  const activeTab = useDiagramStore((state) => state.activeTab);
  const diagram = useDiagramStore((state) => state.diagrams[state.activeTab]);
  const layoutEngine = useConfigStore((state) => state.layoutEngine);
  const setLayoutEngine = useConfigStore((state) => state.setLayoutEngine);

  const version = (
    <span className="statusbar-version">Reef {REEF_VERSION}</span>
  );

  if (!activeTab || !diagram) {
    return <footer className="statusbar">{version}</footer>;
  }

  const engines = layoutEnginesFor(diagram.type);
  const ownLayout =
    engines && !(layoutEngine in engines)
      ? `${Object.keys(engines)[0].replace(/^./, (c) => c.toUpperCase())} layout`
      : null;

  return (
    <footer className="statusbar">
      <SyncStatus
        isSyncedWithDisk={isSyncedWithDisk(diagram)}
        isUnderReview={!!diagram.review}
      />
      <span className="statusbar-sep">·</span>
      {/* A diagram type with a layout of its own, such as a mindmap's tree, has nothing to pick. */}
      {ownLayout ? (
        <span>{ownLayout}</span>
      ) : (
        <Dropdown
          value={layoutEngine}
          options={LAYOUT_OPTIONS}
          onChange={(engine) => {
            setLayoutEngine(engine);
            applyAllSources();
          }}
        />
      )}
      {/* A diagram without a diagram type picks one in the diagram selector. */}
      {diagram.type && (
        <>
          <span className="statusbar-sep">·</span>
          <Dropdown
            value={diagram.type}
            options={DIAGRAM_TYPE_OPTIONS}
            onChange={(type) => changeDiagramType(activeTab, type)}
          />
        </>
      )}
      <span className="statusbar-sep">·</span>
      <span>{stripExt(activeTab)}</span>
      {version}
    </footer>
  );
}
