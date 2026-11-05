# Render tree

What renders what, and with which props?

```mermaid
flowchart TD
    classDef component fill:#7fd6ad,stroke:#1f9d7c,color:#0e3324

    subgraph react [React]
        App --> AppBar
        App --> TabBar
        App --> SourcePanel
        App --> Editor
        App --> StatusBar
        Editor -->|"loading"| Loading
        Editor -->|"failed"| ErrorBanner
        Editor -->|"diagram, tabName"| FlowchartClassStrategy
        Editor -->|"diagram"| FallbackStrategy
        FlowchartClassStrategy -->|"graph, positioned, editing"| Renderer
        Renderer --> ErrorBanner
        Renderer -->|"graph, positioned, editing"| GraphView
        GraphView -->|"node, actions"| NodeInspector
        GraphView -->|"relation, actions"| EdgeInspector
        GraphView -->|"classes, onEdit"| Legend
        FallbackStrategy -->|"source"| ReadOnlyView
    end
    class App,AppBar,TabBar,SourcePanel,Editor,StatusBar,FlowchartClassStrategy,FallbackStrategy,Loading,Renderer,ErrorBanner,GraphView,NodeInspector,EdgeInspector,Legend,ReadOnlyView component
```

`Editor` routes on the diagram's `status`, then on its type:
- `loading` (its first run hasn't finished): `Loading`, the spinner.
- `failed` (every run so far failed to parse or lay out): only `ErrorBanner`.
- `ready`, and the type is in `editorRegistry`: its strategy (`FlowchartClassStrategy`).
- `ready`, any other type: `FallbackStrategy`, the one read-only fallback for diagrams Reef doesn't
  support, with the Read-only badge. It also renders `ErrorBanner`. Inside `GraphView`, React Flow
draws `GraphNode` and the relation edges; `ReadOnlyView` draws Mermaid's SVG in a `ZoomPane`.
`editing` is only given for Flowchart: `apply(command)` plus the two inspectors.

Code: `app/src/components/App.jsx`, `components/editor/Editor.jsx`, `components/renderer/Renderer.jsx`,
`components/renderer/GraphView.jsx`, `components/ui/Loading.jsx`.
