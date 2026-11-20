// Project the app tests open, with one diagram of each diagram type the app shows differently.
export const SAMPLE_PROJECT = {
  path: "~/project/diagrams",
  files: [
    {
      path: "sequence.mmd",
      source: `sequenceDiagram
    autonumber
    actor Agent as AI agent
    participant Watcher as File watcher
    participant Bridge as Mermaid bridge
    participant Store as Diagram store
    participant Editor
    participant Renderer

    Agent-)Watcher: writes flow.mmd
    activate Watcher
    Watcher->>Watcher: compare with our last write
    Watcher->>Bridge: changed source
    deactivate Watcher
    activate Bridge
    alt parses cleanly
        Bridge->>Store: type + graph model
        Store-->>Editor: diagram changed
        activate Editor
        Editor->>Editor: lay out graph model
        Editor->>Renderer: graph + positioned model
        deactivate Editor
    else parse error
        Bridge-->>Store: error, keep last good model
        Note over Store,Renderer: view keeps the last good render
    end
    deactivate Bridge
    loop until it passes
        Agent->>Agent: reef validate flow.mmd
    end
`,
    },
    {
      path: "classes.mmd",
      source: `classDiagram
    class EditorRegistry
    class EditorStrategy
    class FlowchartClassStrategy
    class SequenceStrategy
    class FallbackStrategy
    EditorRegistry o-- EditorStrategy
    EditorStrategy <|.. FlowchartClassStrategy
    EditorStrategy <|.. SequenceStrategy
    EditorStrategy <|.. FallbackStrategy
`,
    },
    {
      path: "pie.mmd",
      source: `pie title Editor strategies in v1
    "Editable" : 2
    "Read-only fallback" : 1
`,
    },
    {
      path: "TextBasedEditFlow.mmd",
      source: `flowchart TD
    classDef Bridge fill:#8fb8fb,stroke:#2f6fed,color:#102040
    classDef Editor fill:#7fd6ad,stroke:#1f9d7c,color:#0e3324
    classDef Renderer fill:#f9c877,stroke:#b4790a,color:#402a05
    classDef LayoutEngine fill:#6fd0d9,stroke:#1b8a93,color:#0b3335

    Start([Edit source text]) --> Parse[Diagram bridge parses source]:::Bridge
    Parse --> ParsedOK{Parsed without error?}:::Bridge
    ParsedOK -->|No| KeepLast[Record parse error]:::Bridge
    KeepLast --> ErrorBanner[Show error banner]:::Renderer
    ErrorBanner --> KeepOldView([Keep old view])
    ParsedOK -->|Yes| UpdateStore[Update diagram type, graph model and clear parse error]:::Bridge
    UpdateStore --> GraphShaped{Supported diagram type?}:::Editor
    GraphShaped -->|No| MermaidFallback[Mermaid fallback read-only view]:::Renderer
    MermaidFallback --> UpdateView([Update view])
    GraphShaped -->|Yes| RunLayout[Convert graph to positioned model]:::LayoutEngine
    RunLayout --> LayoutOK{Layout succeeded?}:::Editor
    LayoutOK -->|No| ErrorBanner
    LayoutOK -->|Yes| StrategyRegistered{Edit strategy registered?}:::Editor
    StrategyRegistered -->|Yes| EditableView[Editable view]:::Renderer
    StrategyRegistered -->|No| FallbackGraphView[Read-only view]:::Renderer
    EditableView --> UpdateView
    FallbackGraphView --> UpdateView
`,
    },
  ],
};
