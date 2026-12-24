# Commands

Which edit commands exist, what triggers them, which rule applies?

| Command | Triggered from | Rule |
| --- | --- | --- |
| `setNodeType` | NodeInspector: Process, Decision, Terminator | `canSetNodeType`: the node's relations must fit the role the type gives it, so a node with relations in and out can't become a Terminator; types that don't fit are disabled |
| `setNodeClass` | NodeInspector: class swatch | The node's own class again clears it |
| `deleteNode` | NodeInspector: delete, or Delete | Also deletes its relations, leaves the notes of a deleted class free, and in a mindmap deletes everything below the idea (never the central idea); the node before it in the flow is selected, or the node after it, or nothing |
| `setNodeLabel` | Double-click node, type, Enter, click away or select something else | A class takes the name as its id when it is a plain id no other node has, and its relations and notes follow; otherwise only its label changes. A generic type typed with the name (`List<T>` or `List~T~`) becomes the class's generic type |
| `setClassMembers` | Double-click a class's attributes or methods, one member per line, Ctrl+Enter or Cmd+Enter, click away or select something else | Lines are trimmed; empty lines are dropped |
| `setClassAnnotations` | ClassInspector: a stereotype, or 1 to 5 | The class's stereotype again, or None, removes it |
| `addNote` | ClassInspector: add note | Adds a note named `noteN` for the class, tied to it by a note link; its text is edited right away |
| `setNodeClass` in a mindmap | MindmapInspector: a swatch, or C and Shift+C | Gives the selected idea a color of the palette, and every idea below it that has the color it had, written as each one's class after `:::`; ideas with a color of their own keep it; the palette is CSS in the front matter's `themeCSS`, with the color's text color when it reads well on the fill, else a readable one. The idea's color again removes it |
| `setSubgraphLabel` | Double-click a subgraph's title, or Enter on a selected subgraph | Trimmed; empty shows the id |
| `setSubgraphDirection` | SubgraphInspector: a direction, or 1 to 5 | None follows the diagram's direction |
| `setSubgraphClass` | SubgraphInspector: a class swatch, or C and Shift+C | The subgraph's own class again clears it |
| `groupInSubgraph` | NodeInspector or SubgraphInspector: put in a new subgraph, or G on a selected node or subgraph | A new subgraph `GroupN` takes the item's place and holds it; it is selected and renamed |
| `moveSubgraph` | Shift+drag a subgraph's title | Into another subgraph or to the top, with its content; never into itself or a subgraph inside it (`subgraphMoves`, `dropLanding`) |
| `ungroupSubgraph` | SubgraphInspector: ungroup, or Delete on a selected subgraph | Its content goes where the subgraph was; relations to the subgraph itself go with it |
| `deleteSubgraph` | SubgraphInspector: delete | Deletes everything in it, with their relations |
| `setNodeIcon` | MindmapInspector: icon field, Enter or click away | Trimmed; empty removes the icon |
| `moveBranch` | Shift+drag an idea of a mindmap | Moves the idea with everything below it under another idea at a place among its children (`branchMoves`, `dropLanding`); refused under itself; the central idea doesn't move |
| `addScopeStart` | StateInspector: start here | Adds a transition to the state from the start of the scope it is in, and that start when the scope has none yet. Does nothing when the transition is there already |
| `addScopeEnd` | StateInspector: lead to the end | Adds a transition from the state to the end of the scope it is in, and that end when the scope has none yet |
| `addStateNote` | StateInspector: add note | Adds a note on the right of the state, in the same scope, which is selected and edited right away |
| `setNotePosition` | StateInspector on a note: Left or Right | Puts the note on that side of its state |
| `setEdgeMultiplicity` | ClassRelationInspector: the field of either end, Enter or click away | Trimmed; empty removes it |
| `flipEdge` | ClassRelationInspector: swap the ends | The multiplicities swap with the ends |
| `moveNode` | Shift+drag a node | Moves the node into another subgraph or to the top (as the last node there), or before another node in its own subgraph; the layout follows the order nodes are written in. The drag offers only moves that change something (`nodeMoves`) |
| `addEdge` | Drag from node, drop on node, or R, arrow keys and Enter | `canConnect`; a Flow in a flowchart, an Association in a class diagram (`diagramEditing`). A note takes no relations |
| `addNodeFrom` | Drag from node, drop on empty canvas, or N | `canAddNodeFrom`; adds a "New step" process node joined by a Flow, or in a class diagram an empty class `NewClass` joined by an Association, which is selected and renamed right away. Dropped on the canvas, it goes into the subgraph under the drop point, or at the top outside every subgraph (`newStepPlacements`, `dropLanding`); with N, into its source's subgraph |
| `setEdgeEndpoints` | Drag a relation's line, drop on node | `canConnect`, the moved relation not counted |
| `setEdgeRelation` | EdgeInspector: Flow, Link, Alternative. ClassRelationInspector: Association, Inheritance, Realization, Composition, Aggregation, Dependency, Link, Dashed link. Or 1 to 8 | A note link has none to pick |
| `deleteEdge` | EdgeInspector: delete, or Delete | The node the relation started at is selected; deleting a note link leaves the note free |
| `setEdgeLabel` | Double-click label or "+ Label", type, Enter, click away or select something else | Trimmed; empty text removes the label |
| `addClass` | Legend: New swatch (opens its style menu), New label (opens its name) | Named `ClassN`; light blue fill |
| `setClassStyle` | Legend: style menu, 300 ms after the last change | The border is the fill darkened. In a mindmap, every idea with the color takes the new one |
| `renameClass` | Legend: double-click class name | Empty or unchanged does nothing; nodes using it follow |
| `deleteClass` | Legend: × | Nodes using it lose the class |
| `takeChange` | Review: ✓ on a change, or on a class in the legend | Copies one node, relation, subgraph or class from the changed file (a removed class leaves its nodes without it), with the nodes, subgraph and class it needs; a new node brings its relations to the nodes the diagram has; a removed node goes with its relations. A relation of a new or removed node has no ✓ of its own (`isOwnChange`) |

The connection rule, `canConnect`, answers for the preview while dragging and for the drop:

| Rule | Detail |
| --- | --- |
| Node roles | A diamond is a Decision; a stadium with an incoming relation is an End, otherwise a Start; anything else is a Process |
| Limits per role | Start: 1 outgoing, 0 incoming. End: 0 outgoing, any number incoming. Others: no limit. A stadium takes the role the new relation gives it, so one without relations takes a relation either way and becomes a Start or an End |
| No duplicates | A second relation in the same direction between the same two nodes is refused |
| Relation to itself | Only after the pointer has left the node and come back, or by moving a relation's end onto the node at its other end |
| Moving an end | The relation being moved doesn't count for duplicates or limits; dropping on empty canvas does nothing |

Every command goes through `applyGraphEdit(tab, command)` (`flows/graphEdit.mmd`).
Code: `app/src/editing/applyEditToGraph.js`, `classEdits.js`, `diagramEditing.js`; rules in `app/src/editing/rules/canConnect.js`;
triggers in `app/src/components/renderer/GraphView.jsx`, `GraphNode.jsx`, `RelationEdges.jsx`,
`ClassBox.jsx`, `app/src/components/editor/NodeInspector.jsx`, `EdgeInspector.jsx`, `ClassInspector.jsx`,
`ClassRelationInspector.jsx`, `app/src/components/ui/Legend.jsx`.
