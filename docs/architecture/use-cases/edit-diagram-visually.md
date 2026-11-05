# Edit diagram visually

What happens across layers when the user changes a Flowchart in the graph view?

```mermaid
sequenceDiagram
    actor User
    box rgb(15,80,60)   Components
        participant GraphView
        participant SourcePanel
    end
    box rgb(105,80,10)  Editing
        participant canConnect
    end
    box rgb(30,64,110)  Pipeline
        participant applyGraphEdit
    end
    box rgb(70,40,110)  Stores
        participant diagramStore@{ "type": "database" }
    end

    User->>GraphView: drags, double-clicks, or picks in an inspector or the legend
    Note over GraphView: gesture machines turn pointer events into commands, see gestures/*.md
    GraphView->>canConnect: may this relation be made?
    canConnect-->>GraphView: yes or no, for the preview and for the drop
    GraphView->>applyGraphEdit: command
    Note over applyGraphEdit: graphEdit pipeline, see flows/graphEdit.md
    applyGraphEdit->>diagramStore: matched set, or error
    diagramStore-->>GraphView: diagram changed, layout transition
    diagramStore-->>SourcePanel: the rewritten text, unless an edit is pending
```

Every command and its trigger is in `commands.md`. The edit works on the graph of the last text
that parsed; text still waiting in the source panel replaces it when its wait ends, and committed
text that doesn't parse is replaced by the edit (D6). Only Flowchart diagrams can be edited. A decision node only reacts to the pointer inside its
diamond.

Entry point: `applyGraphEdit(tab, command)` in `app/src/pipeline/applyGraphEdit.js`. Gestures:
`app/src/editing/gestures/`; rules: `app/src/editing/rules/canConnect.js`.
