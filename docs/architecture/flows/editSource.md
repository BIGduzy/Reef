# Edit source pipeline

Which steps does committed source text pass through, and where can it stop?

```mermaid
flowchart TD
    classDef pipeline  fill:#8fb8fb,stroke:#2f6fed,color:#102040

    subgraph editSource [Edit source pipeline]
        parseSource[Parse source]
        layoutSteps[[Layout steps]]
    end
    class parseSource,layoutSteps pipeline

    changed([Source text committed]) --> parseSource
    parseSource -->|parsed| layoutSteps
    parseSource -->|error| failed([Error shown with the failed text, previous diagram kept])
    layoutSteps --> outcome([See flows/layoutSteps.md])
```

A parse error stops the run: the store keeps the previous matched set and shows the error; the
failed text stays in the source panel. A parse that succeeds continues into the layout steps.

Changing the layout engine runs every diagram's latest text through this pipeline again
(`applyAllSources()`); the status bar's type picker runs the active one with the picked type, which
replaces the type the text parses as.

Entry points: `applySource(tab, source, { type })` and `applyAllSources()` in
`app/src/pipeline/applySource.js`.
Steps: `app/src/pipeline/editSource.js`. The parser is passed in (Mermaid needs a DOM); tests stub it.
Used by: `use-cases/edit-diagram-as-text.md`, `use-cases/open-project.md`,
`use-cases/create-new-diagram.md`, `use-cases/change-layout-engine.md`, `flows/graphEdit.md`.
