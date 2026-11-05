# Reject invalid write

What happens across layers when committed text can't be parsed or laid out?

```mermaid
sequenceDiagram
    actor User
    box rgb(15,80,60)   Components
        participant SourcePanel
        participant ErrorBanner
        participant Editor
    end
    box rgb(30,64,110)  Pipeline
        participant applySource
    end
    box rgb(70,40,110)  Stores
        participant diagramStore@{ "type": "database" }
    end

    SourcePanel->>applySource: source text
    Note over applySource: editSource pipeline stops, see flows/editSource.md
    applySource->>diagramStore: error with the failed text
    diagramStore-->>ErrorBanner: error
    ErrorBanner-->>User: "Can't parse:" or "Can't lay out:" and the message
    diagramStore-->>Editor: previous diagram, unchanged
    diagramStore-->>SourcePanel: the failed text, also after switching tabs
    User->>SourcePanel: fixes the text
    SourcePanel->>applySource: source text
    applySource->>diagramStore: matched set, error cleared
```

Parser messages are cleaned: Mermaid's dump of the whole text and its list of expected tokens are
dropped. A layout failure takes the same route: the banner says "Can't lay out:" and the previous
diagram stays (`flows/layoutSteps.md`). A diagram whose first run fails has no previous diagram, so
the editor shows only the banner.

Entry point: `applySource(tab, source)` in `app/src/pipeline/applySource.js`. Banner:
`app/src/components/ui/ErrorBanner.jsx`.
