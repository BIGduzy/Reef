import { useReefStore, stripExt } from '../store'
import { Dropdown } from './Dropdown'
import { SyncStatus } from './SyncStatus'

// Alphabetical. Only Flowchart and Sequence have an editor strategy so far.
const DIAGRAM_TYPE_OPTIONS = [
  { value: 'Class', label: 'Class', disabled: true },
  { value: 'Flowchart', label: 'Flowchart' },
  { value: 'Sequence', label: 'Sequence' },
  { value: 'State diagram', label: 'State diagram', disabled: true },
  { value: 'Swimlane', label: 'Swimlane', disabled: true },
]

const LAYOUT_OPTIONS = [
  { value: 'dagre', label: 'Dagre' },
  { value: 'd2', label: 'D2', disabled: true },
]

export function StatusBar() {
  const activeTab = useReefStore((state) => state.activeTab)
  const diagram = useReefStore((state) => state.diagrams[state.activeTab])
  const layoutEngine = useReefStore((state) => state.layoutEngine)
  const setLayoutEngine = useReefStore((state) => state.setLayoutEngine)
  const setDiagramType = useReefStore((state) => state.setDiagramType)

  if (!activeTab || !diagram) {
    return <footer className="statusbar"></footer>
  }

  return (
    <footer className="statusbar">
      <SyncStatus synced={diagram.synced} />
      <span className="statusbar-sep">·</span>
      <Dropdown value={layoutEngine} options={LAYOUT_OPTIONS} onChange={setLayoutEngine} />
      <span className="statusbar-sep">·</span>
      <Dropdown
        value={diagram.type}
        options={DIAGRAM_TYPE_OPTIONS}
        onChange={(type) => setDiagramType(activeTab, type)}
      />
      <span className="statusbar-sep">·</span>
      <span>{stripExt(activeTab)}</span>
    </footer>
  )
}
