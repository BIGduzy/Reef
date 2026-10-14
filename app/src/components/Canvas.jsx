import { useReefStore } from '../store'

export function Canvas() {
  const activeTab = useReefStore((state) => state.activeTab)
  const diagram = useReefStore((state) => state.diagrams[state.activeTab])

  if (!activeTab || !diagram) {
    return (
      <main className="canvas-wrap">
        <p className="canvas-empty">No diagram open</p>
      </main>
    )
  }

  return (
    <main className="canvas-wrap">
      <div className="canvas">
        <svg className="canvas-edges" viewBox="0 0 900 560" preserveAspectRatio="none">
          <defs>
            <marker
              id="wf-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M0,0 L10,5 L0,10 z"></path>
            </marker>
          </defs>
          {diagram.edges.map((edge) => (
            <path
              key={`${edge.from}-${edge.to}`}
              className="edge"
              d={edge.path}
              markerEnd="url(#wf-arrow)"
            ></path>
          ))}
        </svg>

        {diagram.nodes.map((node) => (
          <div
            key={node.id}
            className={node.core ? 'node node-core' : 'node'}
            style={{ left: node.x, top: node.y }}
          >
            <span className="node-label">{node.label}</span>
          </div>
        ))}
      </div>
    </main>
  )
}
