# Edit diagram as text

What happens across layers when the user types in the source panel?

```mermaid
sequenceDiagram
    actor User
    box rgb(15,80,60)   Components
        participant SourcePanel
        participant TabBar
        participant Editor
        participant Renderer
    end
    box rgb(30,64,110)  Pipeline
        participant applySource
    end
    box rgb(70,40,110)  Stores
        participant diagramStore@{ "type": "database" }
    end

    User->>SourcePanel: types (Tab inserts four spaces)
    SourcePanel-->>User: text and highlighting update at once
    SourcePanel->>diagramStore: text is pending
    diagramStore-->>TabBar: unsaved dot on the tab
    SourcePanel->>SourcePanel: wait for 300 ms without typing
    SourcePanel->>applySource: source text
    SourcePanel->>diagramStore: text no longer pending
    Note over applySource: editSource pipeline, see flows/editSource.md
    applySource->>diagramStore: matched set, or error
    diagramStore-->>Editor: diagram changed
    Editor->>Renderer: graph and positioned model
    Renderer-->>User: layout transition over 240 ms
    diagramStore-->>SourcePanel: source text, unless an edit is pending
```

Until the new matched set is committed, the previous diagram stays on screen. The transition
glides nodes, morphs relations, fades new ones in; it snaps when nothing is shared, nothing moved,
or reduced motion is on. If the text doesn't parse, see `reject-invalid-write.md`.

Entry point: `applySource(tab, source)` in `app/src/pipeline/applySource.js`, called from
`app/src/components/ui/SourcePanel.jsx`.
