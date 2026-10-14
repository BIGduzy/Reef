import { useReefStore } from '../store'
import { Logo } from './Logo'

export function AppBar() {
  const projectPath = useReefStore((state) => state.projectPath)
  const editingPath = useReefStore((state) => state.editingPath)
  const startEditPath = useReefStore((state) => state.startEditPath)
  const setProjectPath = useReefStore((state) => state.setProjectPath)

  return (
    <header className="appbar">
      <div className="appbar-brand">
        <Logo className="appbar-logo" />
        <span className="appbar-name">Reef</span>
      </div>
      {editingPath ? (
        <input
          className="appbar-path-input"
          defaultValue={projectPath}
          autoFocus
          onFocus={(event) => event.target.select()}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.target.blur()
          }}
          onBlur={(event) => setProjectPath(event.target.value)}
        />
      ) : (
        <div className="appbar-path" onDoubleClick={startEditPath}>
          {projectPath}
        </div>
      )}
    </header>
  )
}
