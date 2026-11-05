# View read-only diagram

What happens across layers when the user opens a diagram that can't be edited?

```mermaid
sequenceDiagram
    actor User
    box rgb(15,80,60)   Components
        participant TabBar
        participant Editor
        participant FallbackStrategy
        participant ReadOnlyView
        participant FlowchartClassStrategy
    end
    box rgb(15,85,90)   Domain
        participant render
    end
    box rgb(70,40,110)  Stores
        participant diagramStore@{ "type": "database" }
    end

    User->>TabBar: opens a tab
    TabBar->>diagramStore: activate it
    diagramStore-->>Editor: diagram
    alt a type without an editor (Sequence, Pie, …)
        Editor->>FallbackStrategy: diagram
        FallbackStrategy-->>User: Read-only badge
        FallbackStrategy->>ReadOnlyView: source text
        ReadOnlyView->>render: source text
        render-->>ReadOnlyView: drawing, or error
        ReadOnlyView-->>User: drawing that zooms, pans and fits
    else a Class diagram
        Editor->>FlowchartClassStrategy: diagram, without edit actions
        FlowchartClassStrategy-->>User: graph view, nothing selectable
    end
```

`ReadOnlyView` shows a spinner during its first drawing, keeps the last drawing when a later one
fails, and says "Can't preview" when it never drew.

Code: `app/src/components/editor/Editor.jsx` (routing), `FallbackStrategy.jsx`,
`app/src/components/renderer/ReadOnlyView.jsx`; `render` in `app/src/domain/mermaid/index.js`.
