# Create relation

Which states does dragging a new relation out of a node go through?

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> dragging: moved 5 px from a node
    dragging --> dragging: pointer leaves the start node
    dragging --> idle: dropped on a node that accepts it, relation added
    dragging --> idle: dropped on a node that refuses it
    dragging --> idle: released on empty canvas, new step and relation added
```

React Flow tracks the press and reports the drag once the pointer has moved 5 px (the machine's
`DRAG_THRESHOLD`). Whether a node accepts the drop is `canConnect`; the preview colours follow the
same rule. The start node accepts only after the pointer has left it. A new step needs
`canAddNodeFrom`.

Machine: `createRelation` in `app/src/editing/gestures/createRelation.js`. Hook:
`app/src/components/renderer/useCreateRelation.js`, wired in `GraphView.jsx`.
