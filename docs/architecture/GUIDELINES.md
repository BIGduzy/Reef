# Architecture and Diagram Guidelines

These rules apply to all code under `src/` and all diagrams under`docs/architecture/`.
When code and this document disagree, fix the code or amend this document in the same change.
Rules have IDs(A1, C5, H3, ...) so reviews and reports can cite them.

The examples use this project's names but are illustrative. Data shapes and signatures
may differ from the real code; the rule an example shows is what matters.

---

## Part 1: Architecture

### Layers

  | Layer | Folder | Contains | React ? |
| ---| ---| ---| ---|
| Components | `src/components/` | React components, the registries that map a type to a component, UI - only hooks(DOM event wiring, animation) | Yes |
| Pipeline | `src/pipeline/` | `runPipeline`, pipelines(arrays of steps), entry functions that run a pipeline and commit its outcome | No |
| Editing | `src/editing/` | Edit commands, `applyEditToGraph`, rule functions, gesture state machines | No |
| Domain | `src/domain/` | Graph model, Mermaid parse / serialize, layout engines and`layoutEngineFor`, geometry(sizes, routes), node types and behaviour | No |
| Stores | `src/stores/` | Zustand stores: state and state - only actions | No(only`zustand`) |

  ```mermaid
flowchart TD
    components[Components<br/>render, route, wire events]
    pipeline[Pipeline<br/>run steps, commit results]
    editing[Editing<br/>commands, rules, gesture machines]
    domain[Domain<br/>parse, serialize, layout, geometry]
    stores[(Stores<br/>state only)]

    components --> pipeline
    components --> editing
    components --> stores
    components --> domain
    pipeline --> editing
    pipeline --> domain
    pipeline --> stores
    editing --> domain
    stores --> domain
```

### A.Dependencies

  - ** A1 ** Imports follow the arrows above and nothing else. In particular: Domain imports no other layer; Editing imports only Domain; Pipeline never imports Components; Stores import Domain only for types and defaults.
- ** A2 ** Only Components import `react` or`react-dom`.
- ** A3 ** Stores never trigger parsing, serialization, layout or any other pipeline work.A store action changes state and returns.
- ** A4 ** Diagram data(`source`, `type`, `graph`, `positioned`, `error`) is written to the store only by pipeline entry functions.Components write UI state(tabs, active tab, selection, panel mode, project path) directly through store actions.
- ** A5 ** No circular imports.

** Example: store actions(A3, A4) **

  ```js
// Bad (A3): setting the source makes the store start parsing
setSource: (tab, text) => {
  set((state) => ({ diagrams: { ...state.diagrams, [tab]: { ...state.diagrams[tab], source: text } } }))
  bridge.parse(text)
},

// Bad (C5): one field of the matched set changes on its own
setGraphModel: (tab, graph) =>
  set((state) => ({ diagrams: { ...state.diagrams, [tab]: { ...state.diagrams[tab], graph } } })),
```

    ```js
// Good: the store only holds state. Only pipeline entry functions call these two.
commitDiagram: (tab, { source, type, graph, positioned }) =>
  set((state) => ({
    diagrams: { ...state.diagrams, [tab]: { ...state.diagrams[tab], source, type, graph, positioned, error: null } },
  })),

setDiagramError: (tab, error) =>
  set((state) => ({ diagrams: { ...state.diagrams, [tab]: { ...state.diagrams[tab], error } } })),

// Good: UI state is written by components directly
closeTab: (name) =>
  set((state) => {
    const tabs = state.tabs.filter((tab) => tab !== name)
    return { tabs, activeTab: state.activeTab === name ? tabs[0] ?? null : state.activeTab }
  }),
```

### B.Components and stores

  - ** B1 ** Feature components(`Editor`, `TabBar`, `SourcePanel`, ...) read the store directly with narrow selectors: one value per selector, or`useShallow` when a selector returns an object or array.Never select the whole state.
- ** B2 ** Reusable presentational components take props only and know nothing about stores.
- ** B3 ** A component rendered for one specific item(a strategy, an inspector) receives that item through props.It may read store * actions * directly.
- ** B4 ** Components don't transform data. They render it, route on it (pick a component from a registry) and turn DOM events into commands or entry-function calls. Any other logic lives in Editing or Domain.

  ** Example: selectors(B1) **

    ```jsx
// Bad: re-renders on every change anywhere in the store
const { activeTab, diagrams } = useDiagramStore((state) => state)

// Bad: builds a new object on every call, so it also re-renders on every change
const current = useDiagramStore((state) => ({ tab: state.activeTab, diagram: state.diagrams[state.activeTab] }))
```

      ```jsx
// Good: one value per selector
const activeTab = useDiagramStore((state) => state.activeTab)
const diagram = useDiagramStore((state) => state.diagrams[state.activeTab])

// Good: several values at once, compared shallowly
const { tabs, activeTab } = useDiagramStore(
  useShallow((state) => ({ tabs: state.tabs, activeTab: state.activeTab })),
)
```

    ** Example: reusable vs.item components(B2, B3) **

      ```jsx
// B2: reusable, props only, usable in the Legend, an inspector or a test
export function Swatch({ fill, stroke, selected, onSelect }) {
  return <button className="swatch" style={{ background: fill, borderColor: stroke }} aria-pressed={selected} onClick={onSelect} />
}

// B3: the item comes in through props; the action comes from the store or an entry function
export function NodeInspector({ tab, node }) {
  return (
    <ShapePicker
      value={node.shape}
      onChange={(type) => applyGraphEdit(tab, { kind: 'setNodeType', node: node.id, type })}
    />
  )
}
```

      ** Example: no data transforms in components(B4) **

        ```jsx
// Bad: the component computes routes itself
const routes = edges.map((edge) => {
  const from = positioned.nodes[edge.source]
  const to = positioned.nodes[edge.target]
  return [from.x + from.width / 2, from.y + from.height, to.x + to.width / 2, to.y]
})

// Good: geometry lives in Domain; the component only renders the result
const routes = drawnRoutes(graph, positioned)
```

### C.Pipelines

  - ** C1 ** Use a pipeline when data passes through two or more steps, any step may stop the flow, and the result is committed.Don't use one for single-step state changes (use a store action) or for interactions that develop over time (use a gesture machine, D5).
    - ** C2 ** Pipelines are plain arrays of steps run by`runPipeline`.The runner stays minimal: no branching, parallel or nested runners.Compose pipelines by spreading arrays: `[applyCommand, serializeGraph, ...editSource]`.
- ** C3 ** A step is a named function (verb + object: `parseSource`, `layOutGraph`). It does the work of one diagram box and returns either the next context or`stop(outcome)`.
- ** C4 ** The context stays small.A step returns only what later steps need.The top of each pipeline file lists the context fields.
- ** C5 ** An entry function (`applySource`, `applyGraphEdit`, ...) runs a pipeline and commits the outcome in one store write.The store always holds a * matched set *: `source`, `type`, `graph` and `positioned` that came from the same run.Never set one of them on its own.A failed run sets `error` and keeps the previous matched set.
- ** C6 ** If a pipeline is async, its entry function ignores a result when a newer run has started for the same tab(a revision counter per tab is enough).
- ** C7 ** Pipelines and their steps run in Node without React or a DOM.A step that needs the browser(for example text measurement) receives that capability as an injected function, so tests can stub it.

** Example: the runner(C2) **

  This is the whole runner.It should stay this size.

```js
// src/pipeline/runPipeline.js
const STOP = Symbol('stop')

export const stop = (outcome) => ({ [STOP]: outcome })

export async function runPipeline(steps, ctx) {
  for (const step of steps) {
    const result = await step(ctx)
    if (STOP in result) return result[STOP]
    ctx = result
  }
  return ctx
}
```

    ** Example: a pipeline file(C3, C4, C7) **

      ```js
// src/pipeline/editSource.js
// Context in:  source, preferredEngines, measureText
// parseSource       adds type, graph
// findLayoutEngine  adds engine        (stops without layout for a type without a graph)
// layOutGraph       returns the matched set: source, type, graph, positioned
import { stop } from './runPipeline'
import { canSerialize, parseDiagram } from '../domain/mermaid'
import { layoutEngineFor, layOut } from '../domain/layout'
import { drawnSizes } from '../domain/geometry'

export const layoutSteps = [findLayoutEngine, layOutGraph]
export const editSource = [parseSource, ...layoutSteps]

function parseSource(ctx) {
  const parsed = parseDiagram(ctx.source)
  if (!parsed.ok) return stop({ error: parsed.error })
  return { ...ctx, type: parsed.type, graph: parsed.graph }
}

function findLayoutEngine(ctx) {
  const engine = layoutEngineFor(ctx.graph, ctx.preferredEngines)
  if (!canSerialize(ctx.type)) return stop({ source: ctx.source, type: ctx.type, graph: ctx.graph, positioned: null })
  return { ...ctx, engine }
}

async function layOutGraph(ctx) {
  try {
    const sizes = drawnSizes(ctx.graph, ctx.measureText)
    const positioned = await layOut(ctx.engine, ctx.graph, sizes)
    return { source: ctx.source, type: ctx.type, graph: ctx.graph, positioned }
  } catch (error) {
    return stop({ error })
  }
}
```

      ** Example: an entry function (C5, C6)**

        ```js
// src/pipeline/applySource.js
const latestRun = new Map() // tab -> revision of the newest run

export async function applySource(tab, source, { measureText = measureTextInBrowser } = {}) {
  const revision = (latestRun.get(tab) ?? 0) + 1
  latestRun.set(tab, revision)

  const preferredEngines = useConfigStore.getState().layoutEngines
  const outcome = await runPipeline(editSource, { source, preferredEngines, measureText })
  if (latestRun.get(tab) !== revision) return // a newer run started; drop this result

  const { commitDiagram, setDiagramError } = useDiagramStore.getState()
  if (outcome.error) setDiagramError(tab, outcome.error)
  else commitDiagram(tab, outcome)
}
```

        ** Example: what not to do (C2, C3, C4) **

          ```js
// Bad (C3): anonymous steps have no name, so the diagram check can't match them
export const editSource = [(ctx) => parse(ctx), (ctx) => layoutIt(ctx)]

// Bad (C2): the runner grows branching; the pipeline no longer reads as a straight line
export const editSource = [parseSource, { when: isGraph, then: layoutSteps, else: [skipLayout] }]

// Bad (C4): every step passes everything along, so steps are coupled through the bag
function parseSource(ctx) {
  return { ...ctx, parsed, tokens, ast, warnings, graph, type, timings }
}
```

          ** Example: testing a pipeline without React(C5, C7) **

            ```js
// src/pipeline/applySource.test.js
// @vitest-environment node
it('keeps the previous diagram when the source does not parse', async () => {
  useDiagramStore.setState({ diagrams: { 'a.mmd': previous } })

  await applySource('a.mmd', 'flowchart TD\n  A -->', { measureText: () => 10 })

  const diagram = useDiagramStore.getState().diagrams['a.mmd']
  expect(diagram).toMatchObject({ source: previous.source, graph: previous.graph, positioned: previous.positioned })
  expect(diagram.error).toBeTruthy()
})
```

### D.Edits and interactions

  - ** D1 ** The source text is the single source of truth.A visual edit never changes the graph in the store.It goes: command → `graphEdit` pipeline → serialize → `editSource` pipeline → commit.
- ** D2 ** Every visual edit is a command: plain data such as `{ kind: 'addEdge', source, target }`. All commands are listed in `docs/architecture/commands.md`.
- ** D3 ** `applyEditToGraph(graph, command)` is pure and returns the next graph.Cascades(for example renaming a class updates every node that uses it) live there.
- ** D4 ** Rules(`canConnect`, connection limits, ...) are pure functions in Editing.The live preview and the final commit call the same function.
- ** D5 ** An interaction with more than two states (for example reconnecting a relation: idle, pressed, moving) is a state machine in `src/editing/gestures/`: a pure `(state, event) => state` function whose result can carry a command to apply. The React hook only wires DOM events to it and renders its state. A simple two-state toggle (for example start editing, then commit) doesn't need one, and neither does a timer that only delays an action, like a debounce.
- ** D6 ** A visual edit works on the graph parsed from the * current * source.What happens when text is still pending(debounce) or doesn't parse is defined explicitly and covered by a test.

  ** Example: a command and the pure edit function (D2, D3)**

    ```js
// A command is plain data
{ kind: 'renameClass', from: 'warning', to: 'alert' }
```

      ```js
// src/editing/applyEditToGraph.js
export function applyEditToGraph(graph, command) {
  switch (command.kind) {
    case 'addEdge':
      return { ...graph, edges: [...graph.edges, { source: command.source, target: command.target }] }

    case 'renameClass': // cascade: every node using the class follows the rename
      return {
        ...graph,
        classes: graph.classes.map((c) => (c.name === command.from ? { ...c, name: command.to } : c)),
        nodes: graph.nodes.map((n) => (n.className === command.from ? { ...n, className: command.to } : n)),
      }

    // ... one case per command in commands.md

    default:
      throw new Error(`Unknown edit command: ${ command.kind } `)
  }
}
```

  ** Example: the visual edit pipeline reuses the text pipeline(D1) **

    ```js
// src/pipeline/graphEdit.js
// Context in:  type, graph, command, preferredEngines, measureText
// applyCommand    replaces graph with the edited graph
// serializeGraph  replaces type and graph with source (editSource parses it again)
export const graphEdit = [applyCommand, serializeGraph, ...editSource]

function applyCommand(ctx) {
  return { ...ctx, graph: applyEditToGraph(ctx.graph, ctx.command) }
}

function serializeGraph(ctx) {
  return { source: serialize(ctx.type, ctx.graph), preferredEngines: ctx.preferredEngines, measureText: ctx.measureText }
}
```

      ```js
// Bad (D1): a visual edit writes the graph straight into the store; the text is now out of date
useDiagramStore.getState().setGraphModel(tab, { ...graph, nodes: [...graph.nodes, newNode] })
```

    ** Example: one rule for preview and commit(D4) **

      ```js
// src/editing/rules/canConnect.js
export function canConnect(graph, sourceId, targetId) {
  if (graph.edges.some((e) => e.source === sourceId && e.target === targetId)) return false // duplicate
  if (atConnectionLimit(graph, sourceId, 'outgoing')) return false // for example an End node
  if (atConnectionLimit(graph, targetId, 'incoming')) return false // for example a Start node
  return true
}
```

        ```js
// Bad (D4): the preview checks one thing and the drop checks another
const previewColor = target && !isDuplicate(source, target) ? 'blue' : 'red'
// ... later, on drop
if (target && !isDuplicate(source, target) && !atLimit(target)) addEdge(source, target)
```

      ** Example: a gesture machine and its hook(D5) **

        ```js
// src/editing/gestures/createRelation.js
// States: idle -> pressed -> dragging -> idle
const DRAG_THRESHOLD = 5

export const idle = { state: 'idle' }

export function createRelation(current, event, graph) {
  switch (current.state) {
    case 'idle':
      if (event.type === 'pointerDown' && event.nodeId) {
        return { state: 'pressed', source: event.nodeId, origin: event.point }
      }
      return current

    case 'pressed':
      if (event.type === 'pointerUp') return idle
      if (event.type === 'pointerMove' && distance(current.origin, event.point) >= DRAG_THRESHOLD) {
        return { ...current, state: 'dragging', point: event.point, target: null, allowed: true }
      }
      return current

    case 'dragging':
      if (event.type === 'pointerMove') {
        const target = event.nodeId ?? null
        const allowed = target ? canConnect(graph, current.source, target) : true
        return { ...current, point: event.point, target, allowed }
      }
      if (event.type === 'pointerUp') {
        if (!current.target) return { ...idle, command: { kind: 'addNodeFrom', source: current.source } }
        if (current.allowed) return { ...idle, command: { kind: 'addEdge', source: current.source, target: current.target } }
        return idle
      }
      return current
  }
}
```

          ```jsx
// src/components/renderer/useCreateRelation.js
// Only wires DOM events to the machine; all decisions are in createRelation.
export function useCreateRelation(tab, graph) {
  const [gesture, setGesture] = useState(idle)

  function send(event) {
    const next = createRelation(gesture, event, graph)
    setGesture(next)
    if (next.command) applyGraphEdit(tab, next.command)
  }

  return { gesture, send }
}
```

### E.Naming and modules

  - ** E1 ** Names say what a value is for.A capability lookup returns the capability(`layoutEngineFor(graph, preferredEngines)`), not a yes / no question about a vague property(`isDiagramSupported`).
- ** E2 ** No module shares its name with a component, ignoring case (`editor.js` next to `Editor.jsx` is not allowed).
- ** E3 ** Flags say what they mean: `isSourcePending`(text not yet committed) is not`isUnsaved`(not written to disk).
- ** E4 ** No catch-all modules(`utils`, `helpers`, `misc`, `logic`, `common`).An `index.js` barrel is allowed only as the public surface of one cohesive folder.

** Example: names(E1–E4) **

| Bad | Problem | Good |
| ---| ---| ---|
| `isDiagramSupported(type)` | Supported by what ? Every diagram opens through the fallback | `layoutEngineFor(graph, preferredEngines)`: returns the engine the next line uses |
| `isGraphType(type)` | Says what, not why; repeats the registry(F2) | `canSerialize(type)` |
| `src/editor.js` next to`Editor.jsx` | Same name, different layer(E2) | split into `src/pipeline/` and `src/editing/` by concern |
| `src/renderer.js`(logic) next to`Renderer.jsx` | Same name, different layer(E2) | `src/domain/geometry/` with `drawnSizes`, `drawnRoutes` |
| `isDirty` that clears 300 ms after typing | Reads as "unsaved", means "not yet committed"(E3) | `isSourcePending` |
| `utils.js` with `clamp`, `parseColor`, `nextTabName` | Catch - all(E4) | each function next to the code that uses it |

** Example: a barrel(E4) **

  ```js
// Bad: groups by "isn't UI", which is not one concern
// src/editor.js
export { usePositionedModel } from './usePositionedModel'
export { useFlowchartEditing } from './useFlowchartEditing'
export { NODE_TYPES, PICKABLE_NODE_TYPES, flowchartNodeRole } from './nodeTypes'
export { nodeBehaviorFor } from './nodeBehavior'
```

    ```js
// Good: the public surface of one folder
// src/pipeline/index.js
export { runPipeline, stop } from './runPipeline'
export { editSource, layoutSteps } from './editSource'
export { graphEdit } from './graphEdit'
export { applySource } from './applySource'
export { applyGraphEdit } from './applyGraphEdit'
```

### F.Registries

  - ** F1 ** Per - type capabilities come from registries: `SERIALIZERS[type]` in Domain, `editorRegistry[type]` in Components.A missing entry leads to a documented fallback.
- ** F2 ** No separate list of types that repeats what a registry already knows.
- ** F3 ** Layout is independent of the diagram type. Dagre and TALA lay out any graph, so there is no list of types an engine supports. The other engines only lay out a tree, and a graph that is one names one of them as its `layoutStyle` (`layoutEnginesOf`). `layOut(engine, graph, sizes, { run })` is the one way to run an engine. It prepares the graph: every item with its size, relations in the direction they flow in, and what the graph itself says about its layout (`layoutFields`, set by the parser). Every engine takes only `(preparedGraph, { run })` and returns the same positioned model, now or as a promise. An engine that runs outside the browser only maps the graph, and gets the program to run passed in as `run`, since Domain can't reach the server(A1).

** Example: registries(F1, F2) **

  ```js
// src/domain/mermaid/index.js
const SERIALIZERS = {
  Flowchart: serializeFlowchart,
  Class: serializeClassDiagram,
}

export function canSerialize(type) {
  return type in SERIALIZERS
}
```

    ```jsx
// src/components/editor/Editor.jsx: routing only
const editorRegistry = {
  Flowchart: GraphStrategy,
  Class: GraphStrategy,
  Mindmap: GraphStrategy,
}

const EditorImpl = diagram.positioned
  ? editorRegistry[diagram.type] ?? FallbackStrategy
  : MermaidFallback
```

    ```js
// Bad (F2): a second list that must be kept in sync with SERIALIZERS by hand
const GRAPH_TYPES = ['Flowchart', 'Class']
if (GRAPH_TYPES.includes(type)) { /* ... */ }
```

---

## Part 2: Diagrams

All diagrams are Mermaid, kept in `docs/architecture/`.

### G.The diagram set

Each diagram answers one question.This is the complete set:

| File | Diagram type | Question it answers | How many |
| ---| ---| ---| ---|
| `overview.mmd` | Flowchart with layers | What are the layers and which way do dependencies point ? | 1 |
| `render-tree.mmd` | Flowchart, top to bottom | What renders what, and with which props ? | 1(top levels only) |
| `stores.md` | Tables | What does each store hold, and which component reads or writes what ? | 1 |
| `flows/<pipeline>.mmd` | Flowchart | Which steps does this data pass through, and where can it stop ? | 1 per exported pipeline |
| `use-cases/<use-case>.mmd` | Sequence diagram | What happens across layers when the user does X ? | 1 per use case |
| `gestures/<gesture>.mmd` | State diagram | Which states does this interaction go through ? | 1 per gesture machine |
| `commands.md` | Table | Which edit commands exist, what triggers them, which rule applies ? | 1 |
| `features.md` | Table | Which single - step features exist, and which store action and rule do they use ? | 1 |

** Example : a diagram file(H7) **

  ~~~
---
title: Edit source pipeline
---
%% Which steps does committed source text pass through, and where can it stop?
flowchart TD
    ...
%% Entry point: `applySource(tab, source)` in `src/pipeline/applySource.js`.
%% Steps: `src/pipeline/editSource.js`. Used by: `use-cases/edit-diagram-as-text.mmd`, `flows/graphEdit.mmd`.
~~~

** Example: `render-tree.mmd` **

  ```mermaid
flowchart TD
    classDef component fill:#7fd6ad,stroke:#1f9d7c,color:#0e3324

    App --> AppBar
    App --> TabBar
    App --> SourcePanel
    App --> ErrorBanner
    App --> Editor
    App --> StatusBar
    Editor -->|"diagram, tabName"| GraphStrategy
    Editor -->|"diagram, tabName"| FallbackStrategy
    Editor -->|"diagram"| MermaidFallback
    GraphStrategy -->|"graph, positioned"| Renderer
    GraphStrategy -->|"node"| NodeInspector
    GraphStrategy -->|"edge"| EdgeInspector
    GraphStrategy -->|"classes"| Legend
    class App,AppBar,TabBar,SourcePanel,ErrorBanner,Editor,StatusBar,GraphStrategy,FallbackStrategy,MermaidFallback,Renderer,NodeInspector,EdgeInspector,Legend component
```

  ** Example: `stores.md` **

| Store | Field | Meaning |
| ---| ---| ---|
| `diagramStore` | `tabs`, `activeTab` | Open tabs in order, and the one shown |
| `diagramStore` | `diagrams[tab]` | Matched set`source`, `type`, `graph`, `positioned`, plus`error` |
| `diagramStore` | `isSourcePending[tab]` | Text typed but not yet committed |
| `diagramStore` | `projectPath` | Folder the project lives in |
| `configStore` | `layoutEngines` | Preferred layout engines |
| `configStore` | `layoutPrograms` | Layout engines outside the browser that can be used |
| `configStore` | `sourcePanelMode` | `closed`, `fixed` or`fit` |

| Component | Reads | Writes |
| ---| ---| ---|
| `Editor` | `activeTab`, `diagrams[activeTab]` | – |
| `TabBar` | `tabs`, `activeTab`, `isSourcePending` | `renameTab`, `closeTab`, `reorderTabs`, `setActiveTab` |
| `SourcePanel` | `diagrams[activeTab].source`, `sourcePanelMode` | `setSourcePending`, `cycleSourcePanelMode`; calls`applySource` |
| `ErrorBanner` | `diagrams[activeTab].error` | – |
| `StatusBar` | `layoutEngines`, `diagrams[activeTab].type` | `setLayoutEngines` |

** Example: `commands.md` **

| Command | Triggered from | Rule |
| ---| ---| ---|
| `setNodeType` | NodeInspector: Process, Decision, Terminator | – |
| `setNodeClass` | NodeInspector: class swatch | Same class again clears it |
| `deleteNode` | NodeInspector: delete | Also deletes its relations |
| `setNodeLabel` | Double - click node, type, Enter or click away | – |
| `addEdge` | Drag from node, drop on node | `canConnect` |
| `addNodeFrom` | Drag from node, drop on empty canvas | `canConnect` for the source side |
| `setEdgeEndpoints` | Drag a relation's line, drop on node | `canConnect`, the moved relation not counted |
  | `setEdgeRelation` | EdgeInspector: relation type | – |
| `deleteEdge` | EdgeInspector: delete | – |
| `setEdgeLabel` | Double - click label or + Label | Empty text removes the label |
| `addClass` | Legend: New swatch, New label | – |
| `setClassStyle` | Legend: swatch | Border is the fill darkened |
| `renameClass` | Legend: class name | Nodes using it follow |
| `deleteClass` | Legend: × | Nodes using it lose the class |

** Example: `features.md` **

| Feature | Component | Store action or entry | Rule |
| ---| ---| ---| ---|
| Rename tab | TabBar | `renameTab` | Old name kept if empty or unchanged; `.mmd` added |
| Close tab | TabBar | `closeTab` | Data kept; first tab activated if it was active |
| Reorder tabs | TabBar | `setActiveTab`, `reorderTabs` | Dragged tab becomes active |
| Edit project path | AppBar | `setProjectPath` | Trimmed; old path kept if empty |
| Toggle source panel | SourcePanel | `cycleSourcePanelMode` | closed → fixed(340 px) → fit(longest line) → closed |
| Change layout engine | StatusBar | `setLayoutEngines`, then`startLayoutSync` | Lays the shown diagram out again, and the others when they are opened |

### H.Diagram rules

  - ** H1 ** One diagram, one question.A sequence diagram with unrelated`alt` branches is a sign to split it or turn it into a table.
- ** H2 ** Labels and messages are plain words.No file paths, function signatures or code in labels.
- ** H3 ** Traceability comes from ** IDs and names, not labels **:
- In a pipeline flowchart, each step node's ID is the step function's name: `parseSource[Parse source]`.Steps are declared one per line, in order, inside`subgraph <pipelineName>`.A pipeline included by spreading appears as one subroutine node whose ID is that pipeline's name: `editSource[[Edit source pipeline]]`.
  - In a gesture state diagram, state names are the machine's state names.
    - In a sequence diagram, participant names are component, store or entry - function names.
- ** H4 ** Don't draw anything twice. When a use case reaches a pipeline, show one message to the entry function plus a note pointing to `flows/<pipeline>.mmd`.
  - ** H5 ** Every flow that crosses into React shows the boundary: a`subgraph` in flowcharts, a`box` in sequence diagrams.
- ** H6 ** Size limits: about 15 nodes in a flowchart, about 20 messages in a sequence diagram.Beyond that, split.
- ** H7 ** Each diagram is a `.mmd` file with its name as the `title`. Below the title, a `%%` comment states its question in one sentence. Below the diagram, `%%` comments list the code entry points. Code names are fine in that prose, outside the diagram.
- ** H8 ** A diagram changes in the same commit as the code it describes.
- ** H9 ** Layer colours are the same everywhere.Copy these definitions exactly:

```
%% flowcharts
classDef component fill:#7fd6ad,stroke:#1f9d7c,color:#0e3324
classDef pipeline  fill:#8fb8fb,stroke:#2f6fed,color:#102040
classDef editing   fill:#f9c877,stroke:#b4790a,color:#402a05
classDef domain    fill:#6fd0d9,stroke:#1b8a93,color:#0b3335
classDef store     fill:#c3a6e8,stroke:#6b3fa0,color:#2a1340

%% sequence diagram boxes
box rgb(15,80,60)   Components
box rgb(30,64,110)  Pipeline
box rgb(105,80,10)  Editing
box rgb(15,85,90)   Domain
box rgb(70,40,110)  Stores
```

  ** Example: labels vs.IDs(H2, H3) **

    ```
%% Bad (H2): code in the label clutters the diagram and goes stale
Parse["parseDiagram() · pipeline/parse.js"]

%% Bad (H3): the label is fine, but the ID doesn't trace to anything
P1[Parse source]

%% Good: plain label, ID is the step function's name
parseSource[Parse source]
```

    ** Example: don't draw a pipeline twice (H4)**

      ```
%% Bad: the use case redraws every step of the pipeline
SourcePanel->>bridge: parse(text)
bridge-->>diagramStore: setDiagramType, setGraphModel
diagramStore-->>Editor: diagram changed
Editor->>layoutEngine: layout(engine, graphModel, sizes)
...

%% Good: one message, one pointer
SourcePanel->>applySource: source text
Note over applySource: editSource pipeline, see flows/editSource.mmd
applySource->>diagramStore: matched set, or error
```

      ** Example: one question per diagram(H1) **

        A sequence diagram with `alt rename a tab / else close a tab / else change the layout engine`
answers three unrelated questions.Single - step features belong in `features.md`.A feature that
starts a pipeline, like changing the layout engine, gets its own short use case diagram.

### Diagram examples

  ** Pipeline flowchart ** (`flows/editSource.mmd`):

```mermaid
flowchart TD
    classDef pipeline fill:#8fb8fb,stroke:#2f6fed,color:#102040

    subgraph editSource [Edit source pipeline]
        parseSource[Parse source]
        findLayoutEngine{Find layout engine}
        layOutGraph[Lay out graph]
    end
    class parseSource,findLayoutEngine,layOutGraph pipeline

    changed([Source text committed]) --> parseSource
    parseSource -->|parsed| findLayoutEngine
    parseSource -->|error| failed([Error shown, previous diagram kept])
    findLayoutEngine -->|found| layOutGraph
    findLayoutEngine -->|none| noLayout([Committed without layout])
    layOutGraph -->|laid out| committed([Matched set committed])
    layOutGraph -->|error| failed
```

  ** Use case sequence diagram ** (`use-cases/edit-diagram-as-text.mmd`):

```mermaid
sequenceDiagram
    actor User
    box rgb(15,80,60) Components
        participant SourcePanel
        participant Editor
        participant Renderer
    end
    box rgb(30,64,110) Pipeline
        participant applySource
    end
    box rgb(70,40,110) Stores
        participant diagramStore@{ "type": "database" }
    end

    User->>SourcePanel: types
    SourcePanel->>SourcePanel: wait for 300 ms without typing
    SourcePanel->>applySource: source text
    Note over applySource: editSource pipeline, see flows/editSource.mmd
    applySource->>diagramStore: matched set, or error
    diagramStore-->>Editor: diagram changed
    Editor->>Renderer: graph and positioned model
    Renderer-->>User: layout transition
```

  ** Gesture state diagram ** (`gestures/create-relation.mmd`):

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> pressed: pointer down on a node
    pressed --> idle: released before moving 5 px
    pressed --> dragging: moved 5 px or more
    dragging --> dragging: pointer moves, preview follows the connection rules
    dragging --> idle: dropped on a node that accepts it, relation added
    dragging --> idle: dropped on empty canvas, new step and relation added
```

---

## Part 3: Checking conformance

Run all automated checks with `npm run check:architecture`, then go through the manual review.Report results per rule ID: ** pass **, ** fail ** (with locations), or ** deviation ** (with the reason, which must also be written in the relevant diagram file or module).

### 1. Dependency rules(A1, A2, A3, A5)

Install`dependency-cruiser` as a dev dependency and add `.dependency-cruiser.cjs`:

```js
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'A1-domain-imports-no-layer',
      severity: 'error',
      from: { path: '^src/domain/' },
      to: { path: '^src/(components|pipeline|editing|stores)/' },
    },
    {
      name: 'A1-editing-imports-only-domain',
      severity: 'error',
      from: { path: '^src/editing/' },
      to: { path: '^src/(components|pipeline|stores)/' },
    },
    {
      name: 'A1-pipeline-below-components',
      severity: 'error',
      from: { path: '^src/pipeline/' },
      to: { path: '^src/components/' },
    },
    {
      name: 'A1-A3-stores-are-state-only',
      severity: 'error',
      from: { path: '^src/stores/' },
      to: { path: '^src/(components|pipeline|editing)/' },
    },
    {
      name: 'A2-react-only-in-components',
      severity: 'error',
      from: { path: '^src/(pipeline|editing|domain|stores)/' },
      to: { path: 'node_modules/(react|react-dom)/' },
    },
    {
      name: 'A5-no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    enhancedResolveOptions: { extensions: ['.js', '.jsx', '.ts', '.tsx'] },
  },
}
```

  ```bash
npx depcruise src --config .dependency-cruiser.cjs
```

### 2. Pipelines match their flowcharts(C2, C3, H3)

This test fails when a step is added, removed, renamed or reordered without updating the diagram, or the other way around.Place it in `src/architecture/pipelineDiagrams.test.js`:

```js
// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as pipelineModule from '../pipeline'

const FLOWS = new URL('../../docs/architecture/flows/', import.meta.url)
const pipelines = Object.fromEntries(
  Object.entries(pipelineModule).filter(([, value]) => Array.isArray(value)),
)

// Node IDs declared inside `subgraph < name > `, in order. A node whose ID is
// another pipeline's name stands for that pipeline's steps.
function stepsInDiagram(name) {
  const text = readFileSync(new URL(`${ name }.mmd`, FLOWS), 'utf8')
  const block = text.match(new RegExp(`subgraph ${ name } \\b[^\\n]*\\n([\\s\\S] *?) \\n\\s * end\\b`))
  if (!block) throw new Error(`flows / ${ name }.mmd has no "subgraph ${name}"`)

  return block[1]
    .split('\n')
    .map((line) => line.match(/^\s*([A-Za-z_]\w*)\s*[[({]/)?.[1])
    .filter(Boolean)
    .flatMap((id) => (id !== name && id in pipelines ? stepsInDiagram(id) : [id]))
}

describe('pipeline flowcharts', () => {
  it.each(Object.keys(pipelines))('%s matches its flowchart', (name) => {
    expect(stepsInDiagram(name)).toEqual(pipelines[name].map((step) => step.name))
  })
})
```

### 3. Pipelines run without React(C7)

All tests under`src/pipeline/`, `src/editing/` and `src/domain/` start with `// @vitest-environment node`.If they pass, those layers don't depend on a DOM.

### 4. Store invariants(A4, C5, C6, D6)

Each entry function has tests that check:

- on success, `source`, `type`, `graph` and `positioned` are written together and `error` is cleared;
- on failure at any step, `error` is set and the previous matched set is unchanged;
- with two overlapping async runs for one tab, only the newer result is committed;
- a visual edit while text is pending or unparseable behaves as specified in D6.

### 5. Text checks(A4, B1, E2, E4)

Each command must print nothing.Use the real names of the commit and error actions in the first one.

```bash
grep -rnE "\b(commitDiagram|setDiagramError)\(" src --include='*.js' --include='*.jsx' | grep -vE "^src/(pipeline|stores)/"
```

  ```bash
grep -rnE "use[A-Z][A-Za-z]*Store\(\s*\(?\s*([a-z]+)\s*\)?\s*=>\s*\1\s*\)" src
```

  ```bash
find src -type f \( -name '*.js' -o -name '*.jsx' -o -name '*.ts' -o -name '*.tsx' \) ! -name 'index.*' ! -name '*.test.*' -exec basename {} \; | sed 's/\.[^.]*$//' | tr '[:upper:]' '[:lower:]' | sort | uniq -d
```

  ```bash
find src -iregex '.*/\(utils\|helpers\|misc\|logic\|common\)\(\.[jt]sx?\)?'
```

This one lists selectors that build objects or arrays.Every hit must use `useShallow`:

```bash
grep -rnE "use[A-Z][A-Za-z]*Store\(\s*\(?\s*[a-z]+\s*\)?\s*=>\s*(\(\{|\[)" src
```

### 6. `package.json` script

  ```json
"check:architecture": "depcruise src --config .dependency-cruiser.cjs && vitest run src/architecture src/pipeline src/editing src/domain"
```

### 7. Manual review

Rules that can't be fully automated:

  | Rule | Check |
| ---| ---|
| B2, B4 | Reusable components import no store; components contain no data transforms beyond display formatting |
| C1 | Every multi - step flow with early exits is a pipeline; no single - step action is a pipeline |
| C4 | Each pipeline file lists its context fields; no step returns fields nothing later uses |
| D2 | `commands.md` lists every `kind` handled by`applyEditToGraph`, and nothing else |
| D5 | Each interaction with more than two states has a machine in `src/editing/gestures/` and a matching`gestures/*.mmd` |
| E1, E3 | Names and flags describe purpose, not a vague property |
| F2 | No hard - coded type lists outside the registries |
| G | Every exported pipeline, use case and gesture machine has its diagram; no other diagrams exist |
| H1, H2, H4–H7 | Go through every diagram file |

### 8. Example report

  | Rule | Result | Details |
| ---| ---| ---|
| A1, A3 | fail | `src/stores/diagramStore.js` imports `src/bridge.js`: `setSource` starts parsing |
| A2 | fail | `src/editor/usePositionedModel.js` imports `react` outside Components |
| B1 | pass | |
| C5 | fail | `setGraphModel` and `setDiagramType` write fields of the matched set separately |
| C7 | deviation | `drawnSizes` needs canvas text measurement; injected as `measureText`, stubbed in tests |
| E2 | fail | `editor.js` / `Editor.jsx`, `renderer.js` / `Renderer.jsx` |
| G | fail | No`gestures/*.md`; `use-cases/other-features.md` mixes unrelated features(H1) |
