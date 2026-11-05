# Change layout engine

What happens across layers when the user picks a layout engine?

```mermaid
sequenceDiagram
    actor User
    box rgb(15,80,60)   Components
        participant StatusBar
        participant Editor
    end
    box rgb(30,64,110)  Pipeline
        participant applyAllSources
    end
    box rgb(70,40,110)  Stores
        participant configStore@{ "type": "database" }
        participant diagramStore@{ "type": "database" }
    end

    User->>StatusBar: picks a layout engine
    StatusBar->>configStore: preferred engine
    StatusBar->>applyAllSources: every diagram's latest text
    Note over applyAllSources: editSource pipeline, see flows/editSource.md
    applyAllSources->>diagramStore: matched set, or error, per diagram
    diagramStore-->>Editor: diagram changed
```

Only Dagre is enabled today (D2 is listed, disabled). Text that doesn't parse fails again, so its
error and the previous diagram stay.

Entry point: `applyAllSources()` in `app/src/pipeline/applySource.js`, called from
`app/src/components/ui/StatusBar.jsx`.
