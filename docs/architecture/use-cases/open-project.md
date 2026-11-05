# Open project

What happens across layers when the app starts and the user opens tabs?

```mermaid
sequenceDiagram
    actor User
    box rgb(15,80,60)   Components
        participant TabBar
        participant SourcePanel
        participant Editor
    end
    box rgb(30,64,110)  Pipeline
        participant applyAllSources
        participant applySource
    end
    box rgb(70,40,110)  Stores
        participant diagramStore@{ "type": "database" }
    end

    Note over applyAllSources: Called once when the app starts
    applyAllSources->>diagramStore: read every diagram's source
    applyAllSources->>applySource: each diagram's source
    Note over applySource: editSource pipeline, see flows/editSource.md
    applySource->>diagramStore: matched set, or error
    diagramStore-->>TabBar: open tabs
    TabBar-->>User: one tab per diagram, TextBasedEditFlow active
    diagramStore-->>SourcePanel: active diagram's source
    diagramStore-->>Editor: active diagram
    Editor-->>User: spinner until its first run finishes, then the graph view, fitted
    User->>TabBar: clicks another tab
    TabBar->>diagramStore: activate it
    SourcePanel->>applySource: text still waiting for the tab left
    diagramStore-->>SourcePanel: the new tab's source
    diagramStore-->>Editor: the new tab's diagram
```

The first layout of a view doesn't animate. The tabs are the sample diagrams.

Entry points: `applyAllSources()` (called from `app/src/main.jsx`) and `applySource(tab, source)` in
`app/src/pipeline/applySource.js`.
