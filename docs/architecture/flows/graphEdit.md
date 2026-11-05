# Graph edit pipeline

Which steps does a visual edit pass through, and where can it stop?

```mermaid
flowchart TD
    classDef pipeline  fill:#8fb8fb,stroke:#2f6fed,color:#102040

    subgraph graphEdit [Graph edit pipeline]
        applyCommand[Apply the edit to the graph]
        serializeGraph[Write the graph as text]
        editSource[[Edit source pipeline]]
    end
    class applyCommand,serializeGraph,editSource pipeline

    edit([Visual edit]) --> applyCommand
    applyCommand --> serializeGraph
    serializeGraph --> editSource
    editSource --> outcome([See flows/editSource.md])
```

The edit works on the graph of the last text that parsed. Text still waiting in the source panel
is committed over it when its 300 ms wait ends; committed text that doesn't parse is replaced
(D6; both cases are known bugs, BUG-1 and BUG-2 in `.agents/reef-spec.toon`).

Entry point: `applyGraphEdit(tab, command)` in `app/src/pipeline/applyGraphEdit.js`. Steps:
`app/src/pipeline/graphEdit.js`; the edit itself: `app/src/editing/applyEditToGraph.js`.
Used by: `use-cases/edit-diagram-visually.md`, `commands.md`.
