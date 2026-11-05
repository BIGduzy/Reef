# Inline rename

Which states does editing a node label, relation label or class name in place go through?

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> renaming: double-click, or a class was just added
    renaming --> idle: Enter, click away or select something else, name committed
    renaming --> idle: class deleted
```

What a commit sends: a node label as typed; a relation label trimmed (empty removes it); a class
name only when it is not empty and changed.

Machine: `inlineRename` in `app/src/editing/gestures/inlineRename.js`. Hook:
`app/src/components/renderer/useInlineRename.js`, used by `GraphView.jsx` and `Legend.jsx`.
