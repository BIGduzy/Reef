import { useReefStore, stripExt } from '../store'

export function TabBar() {
  const tabs = useReefStore((state) => state.tabs)
  const activeTab = useReefStore((state) => state.activeTab)
  const diagrams = useReefStore((state) => state.diagrams)
  const editingTab = useReefStore((state) => state.editingTab)
  const setActiveTab = useReefStore((state) => state.setActiveTab)
  const closeTab = useReefStore((state) => state.closeTab)
  const newDiagram = useReefStore((state) => state.newDiagram)
  const startRename = useReefStore((state) => state.startRename)
  const renameTab = useReefStore((state) => state.renameTab)

  return (
    <nav className="tabbar" aria-label="Open diagrams">
      {tabs.map((name) =>
        name === editingTab ? (
          <span key={name} className="tab is-active tab-editing">
            <input
              className="tab-rename-input"
              defaultValue={stripExt(name)}
              autoFocus
              onFocus={(event) => event.target.select()}
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.target.blur()
              }}
              onBlur={(event) => renameTab(name, event.target.value)}
            />
          </span>
        ) : (
          <button
            key={name}
            type="button"
            className={name === activeTab ? 'tab is-active' : 'tab'}
            onClick={() => setActiveTab(name)}
          >
            {diagrams[name]?.dirty && <span className="tab-dot" title="Unsaved changes"></span>}
            <span className="tab-name" onDoubleClick={() => startRename(name)}>
              {stripExt(name)}
            </span>
            <span
              className="tab-close"
              onClick={(event) => {
                event.stopPropagation()
                closeTab(name)
              }}
            >
              &times;
            </span>
          </button>
        ),
      )}
      <button className="tab tab-new" type="button" title="New diagram" onClick={newDiagram}>
        +
      </button>
    </nav>
  )
}
