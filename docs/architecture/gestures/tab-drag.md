# Tab drag

Which states does reordering tabs by dragging go through?

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> dragging: drag starts, the tab becomes active
    dragging --> dragging: dragged over another tab, moved to its place
    dragging --> idle: drag ends
```

Machine: `tabDrag` in `app/src/editing/gestures/tabDrag.js`, wired in
`app/src/components/ui/TabBar.jsx`.
