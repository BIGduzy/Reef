import {
  isSyncedWithDisk,
  useDiagramStore,
  stripExt,
} from "../../stores/diagramStore";
import { applyAllSources } from "../../pipeline/applySource";
import { changeDiagramType } from "../../pipeline/changeDiagramType";
import { useConfigStore } from "../../stores/configStore";
import { Dropdown } from "./Dropdown";
import { SyncStatus } from "./SyncStatus";

// Diagram types a user can switch to. The disabled ones can't be picked yet.
const DIAGRAM_TYPE_OPTIONS = [
  { value: "Class", label: "Class" },
  { value: "Flowchart", label: "Flowchart" },
  { value: "Sequence", label: "Sequence" },
  { value: "State diagram", label: "State diagram", disabled: true },
  { value: "Swimlane", label: "Swimlane", disabled: true },
];

// Layout engines a user can switch to. The disabled ones aren't supported.
const LAYOUT_OPTIONS = [
  { value: "dagre", label: "Dagre" },
  { value: "d2", label: "D2", disabled: true },
];

/**
 * Bar at the bottom of the app with details of the active diagram
 *
 * Shows whether the diagram is synced with disk, the layout engine, the diagram type and the
 * diagram name. Changing the layout engine lays out every diagram again.
 *
 * @returns {JSX.Element}
 */
export function StatusBar() {
  const activeTab = useDiagramStore((state) => state.activeTab);
  const diagram = useDiagramStore((state) => state.diagrams[state.activeTab]);
  const layoutEngine = useConfigStore((state) => state.layoutEngine);
  const setLayoutEngine = useConfigStore((state) => state.setLayoutEngine);

  if (!activeTab || !diagram) {
    return <footer className="statusbar"></footer>;
  }

  return (
    <footer className="statusbar">
      <SyncStatus
        isSyncedWithDisk={isSyncedWithDisk(diagram)}
        isUnderReview={!!diagram.review}
      />
      <span className="statusbar-sep">·</span>
      <Dropdown
        value={layoutEngine}
        options={LAYOUT_OPTIONS}
        onChange={(engine) => {
          setLayoutEngine(engine);
          applyAllSources();
        }}
      />
      <span className="statusbar-sep">·</span>
      <Dropdown
        value={diagram.type}
        options={DIAGRAM_TYPE_OPTIONS}
        onChange={(type) => changeDiagramType(activeTab, type)}
      />
      <span className="statusbar-sep">·</span>
      <span>{stripExt(activeTab)}</span>
    </footer>
  );
}
