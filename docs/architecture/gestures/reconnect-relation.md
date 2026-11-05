# Reconnect relation

Which states does moving one end of a relation go through?

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> pressed: pressed on a relation's line, nearer end picked
    pressed --> moving: moved 5 px
    moving --> idle: dropped on a node that accepts it, end moved
    moving --> idle: dropped anywhere else, nothing changes
```

While moving, the relation is hidden and doesn't count for duplicates or node limits; it may end
on the node at its other end.

Machine: `reconnectRelation` in `app/src/editing/gestures/reconnectRelation.js`. Hooks:
`app/src/components/renderer/useReconnectRelation.js`, `useReconnectDrag.js`.
