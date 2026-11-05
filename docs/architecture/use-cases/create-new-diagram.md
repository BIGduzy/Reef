# Create new diagram

What happens across layers when the user adds a diagram?

```mermaid
sequenceDiagram
    actor User
    box rgb(15,80,60)   Components
        participant TabBar
        participant Editor
    end
    box rgb(30,64,110)  Pipeline
        participant applySource
    end
    box rgb(70,40,110)  Stores
        participant diagramStore@{ "type": "database" }
    end

    User->>TabBar: clicks +
    TabBar->>diagramStore: new diagram
    diagramStore-->>TabBar: untitled-N added, active, name selected for editing
    TabBar->>applySource: a flowchart with one Start node
    Note over applySource: editSource pipeline, see flows/editSource.md
    applySource->>diagramStore: matched set
    diagramStore-->>Editor: graph view with the Start node
    User->>TabBar: types a name, Enter or clicks away
    TabBar->>diagramStore: rename the tab
```

N counts up with every new diagram. An empty or unchanged name keeps `untitled-N`; `.mmd` is added.

Entry point: `applySource(tab, source)` in `app/src/pipeline/applySource.js`, called from
`app/src/components/ui/TabBar.jsx`; `newDiagram` and `renameTab` in `app/src/stores/diagramStore.js`.
