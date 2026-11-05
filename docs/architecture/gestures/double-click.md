# Double-click

Which states does telling a double-click on a node or label apart go through?

```mermaid
stateDiagram-v2
    [*] --> waiting
    waiting --> clickedOnce: click
    clickedOnce --> waiting: click within 400 ms, double-click
    clickedOnce --> clickedOnce: click 400 ms or later
```

The time of the last click is kept per element: React Flow remounts nodes and edges between the
two clicks.

Machine: `doubleClick` in `app/src/editing/gestures/doubleClick.js`. Hook:
`app/src/components/renderer/useDoubleClick.js`.
