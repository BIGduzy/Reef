# Commands

Which edit commands exist, what triggers them, which rule applies?

| Command | Triggered from | Rule |
| --- | --- | --- |
| `setNodeType` | NodeInspector: Process, Decision, Terminator | `canSetNodeType`: the node's relations must fit the role the type gives it, so a node with relations in and out can't become a Terminator; types that don't fit are disabled |
| `setNodeClass` | NodeInspector: class swatch | The node's own class again clears it |
| `deleteNode` | NodeInspector: delete | Also deletes its relations; the inspector closes |
| `setNodeLabel` | Double-click node, type, Enter, click away or select something else | – |
| `addEdge` | Drag from node, drop on node | `canConnect` |
| `addNodeFrom` | Drag from node, drop on empty canvas | `canAddNodeFrom`; adds a "New step" process node |
| `setEdgeEndpoints` | Drag a relation's line, drop on node | `canConnect`, the moved relation not counted |
| `setEdgeRelation` | EdgeInspector: Flow, Link, Alternative | – |
| `deleteEdge` | EdgeInspector: delete | The inspector closes |
| `setEdgeLabel` | Double-click label or "+ Label", type, Enter, click away or select something else | Trimmed; empty text removes the label |
| `addClass` | Legend: New swatch (opens its style menu), New label (opens its name) | Named `ClassN`; light blue fill |
| `setClassStyle` | Legend: style menu, 300 ms after the last change | The border is the fill darkened |
| `renameClass` | Legend: double-click class name | Empty or unchanged does nothing; nodes using it follow |
| `deleteClass` | Legend: × | Nodes using it lose the class |
| `takeChange` | Review: ✓ on a change, or on a class in the legend | Copies one node, relation, subgraph or class from the changed file (a removed class leaves its nodes without it), with the nodes, subgraph and class it needs; a new node brings its relations to the nodes the diagram has; a removed node goes with its relations. A relation of a new or removed node has no ✓ of its own (`isOwnChange`) |

The connection rule, `canConnect`, answers for the preview while dragging and for the drop:

| Rule | Detail |
| --- | --- |
| Node roles | A diamond is a Decision; a stadium with an incoming relation is an End, otherwise a Start; anything else is a Process |
| Limits per role | Start: 1 outgoing, 0 incoming. End: 0 outgoing, any number incoming. Others: no limit |
| No duplicates | A second relation in the same direction between the same two nodes is refused |
| Relation to itself | Only after the pointer has left the node and come back, or by moving a relation's end onto the node at its other end |
| Moving an end | The relation being moved doesn't count for duplicates or limits; dropping on empty canvas does nothing |

Every command goes through `applyGraphEdit(tab, command)` (`flows/graphEdit.mmd`).
Code: `app/src/editing/applyEditToGraph.js`; rules in `app/src/editing/rules/canConnect.js`;
triggers in `app/src/components/renderer/GraphView.jsx`, `GraphNode.jsx`, `RelationEdges.jsx`,
`app/src/components/editor/NodeInspector.jsx`, `EdgeInspector.jsx`, `app/src/components/ui/Legend.jsx`.
