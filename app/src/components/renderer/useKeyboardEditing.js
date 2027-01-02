import { useEffect, useRef } from "react";
import {
  nearestInDirection,
  nearestLineInDirection,
} from "../../domain/geometry/navigation";
import { sampleRoute } from "../../domain/geometry/routePath";
import { hidesLabel } from "../../domain/stateDiagram";
import { keyAction } from "../../editing/keymap";
import { SUBGRAPH_DIRECTIONS } from "../../editing/subgraphEdits";
import { assignableClasses } from "../../editing/rules/assignableClasses";
import {
  selectionAfterEdgeDelete,
  selectionAfterNodeDelete,
} from "../../editing/selection";
import { canAddNodeFrom, canConnect } from "../../editing/rules/canConnect";

// Direction of each arrow key.
const DIRECTIONS = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

/**
 * Whether a key press goes to something the user types in
 *
 * @param {EventTarget} target Element the key press is for
 * @returns {boolean}
 */
function isTyping(target) {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}

// Points sampled along each relation, to find the relation nearest in a direction.
const POINTS_PER_RELATION = 16;

/**
 * Box the arrow keys look from: the selected node's box, or a selected relation's label point
 *
 * @param {Object} drawn Drawn model with node boxes and edge routes
 * @param {Object} selected Selected node or relation
 * @returns {Object|null}
 */
function lookFrom(drawn, selected) {
  if (selected.kind === "node")
    return drawn.nodes.find((n) => n.id === selected.id) ?? null;
  if (selected.kind === "subgraph")
    return drawn.subgraphs?.find((s) => s.id === selected.id) ?? null;
  const route = drawn.edges.find((e) => e.id === selected.id);
  const point =
    route?.labelPos ?? route?.points[Math.floor(route.points.length / 2)];
  return point ? { x: point.x, y: point.y, width: 0, height: 0 } : null;
}

/**
 * Each relation as points spread along the line it's drawn as
 *
 * @param {Object} drawn Drawn model with edge routes and the curve they're drawn as
 * @returns {{id: string, points: {x: number, y: number}[]}[]}
 */
function relationLines(drawn) {
  return drawn.edges.map((route) => ({
    id: route.id,
    points: sampleRoute(route.points, drawn.edgeCurve, POINTS_PER_RELATION),
  }));
}

/**
 * Class a node gets when the classes are cycled through, after them comes no class
 *
 * @param {Object[]} classDefs Classes of the diagram
 * @param {string|null} current Class the node has (if any)
 * @param {boolean} backwards Whether to go to the class before
 * @returns {string|null}
 */
function cycledClass(classDefs, current, backwards) {
  const names = [null, ...assignableClasses(classDefs).map((c) => c.name)];
  const at = Math.max(names.indexOf(current), 0);
  const step = backwards ? -1 : 1;
  return names[(at + step + names.length) % names.length];
}

// Directions tried in turn for the first target of a new relation.
const FIRST_TARGET_DIRECTIONS = ["down", "right", "left", "up"];

/**
 * Node a new relation from a node first points at: the nearest one below it, or else in another
 * direction
 *
 * @param {Object} drawn Drawn model with node boxes
 * @param {string} source Node the relation starts at
 * @returns {string|null}
 */
function firstTarget(drawn, source) {
  const box = drawn.nodes.find((n) => n.id === source);
  if (!box) return null;
  for (const direction of FIRST_TARGET_DIRECTIONS) {
    const id = nearestInDirection(drawn.nodes, box, direction, source);
    if (id) return id;
  }
  return null;
}

/**
 * Command that sets a subgraph's direction to the one a number key picks (if any)
 *
 * @param {string} subgraph Subgraph to set the direction of
 * @param {number} index Place of the direction in the inspector's order
 * @returns {Object|null}
 */
function subgraphDirectionPick(subgraph, index) {
  if (index < 0 || index >= SUBGRAPH_DIRECTIONS.length) return null;
  return {
    kind: "setSubgraphDirection",
    subgraph,
    direction: SUBGRAPH_DIRECTIONS[index].direction,
  };
}

/**
 * Handles a key press while a relation's target is picked
 *
 * Arrow keys move the target to the nearest node in that direction, Enter adds or moves the relation when
 * the rules allow it and selects the target, and Escape stops. Other keys do nothing meanwhile.
 *
 * @param {KeyboardEvent} event Key press
 * @param {Object} options Options of useKeyboardEditing
 * @returns {void}
 */
function handleConnecting(event, options) {
  const { editing, graph, drawn, connecting, setConnecting, select } = options;
  event.preventDefault();
  if (event.key === "Escape") {
    setConnecting(null);
    return;
  }
  if (event.key === "Enter") {
    const { source, target, movingEdgeId } = connecting;
    if (!canConnect(graph, source, target, { movingEdgeId })) return;
    if (movingEdgeId) {
      const edge = graph.edges.find((e) => e.id === movingEdgeId);
      if (!edge || edge.source !== source) return;
      if (edge.target !== target)
        editing.apply({
          kind: "setEdgeEndpoints",
          edge: movingEdgeId,
          source,
          target,
        });
    } else editing.apply({ kind: "addEdge", source, target });
    setConnecting(null);
    select({ kind: "node", id: target });
    return;
  }
  const direction = DIRECTIONS[event.key];
  if (!direction) return;
  const from = drawn.nodes.find((n) => n.id === connecting.target);
  const others = drawn.nodes.filter((n) => n.id !== connecting.source);
  const id =
    from && nearestInDirection(others, from, direction, connecting.target);
  if (id) setConnecting({ ...connecting, target: id });
}

/**
 * Whether a key press is part of a name typed for a node that wasn't added
 *
 * While the notice that says so is shown, the letters of the name do nothing instead of working as
 * shortcuts. Enter and Escape only take the notice away, and so does any other key, which then does
 * what it always does.
 *
 * @param {KeyboardEvent} event Key press
 * @param {Object} options Options of useKeyboardEditing
 * @returns {boolean}
 */
function isTypedForNothing(event, { notice, showNotice, hideNotice }) {
  if (!notice || event.ctrlKey || event.metaKey || event.altKey) return false;
  const isText = event.key.length === 1 || event.key === "Backspace";
  if (isText) showNotice(notice);
  else if (event.key !== "Shift") hideNotice();
  return isText || event.key === "Enter" || event.key === "Escape";
}

// Shown when N is pressed on a node that takes no more relations, such as the end of a flowchart.
const NO_NEXT_NODE = "Nothing more can follow this node";

/**
 * Keys of the graph editor, for an editable diagram
 *
 * Listens to key presses that don't go to a text field, and selects, renames, adds, retypes,
 * recolors and deletes nodes and relations, as editing/keymap.js lists them. The arrow keys select
 * the nearest node in that direction, and with Shift the relation whose line comes nearest in that
 * direction.
 *
 * @param {Object} options
 * @param {Object} [options.editing] Editor features (if any), nothing happens without them
 * @param {Object} options.graph Graph the edits work on
 * @param {Object} options.drawn Drawn model with node boxes and edge routes
 * @param {Object|null} options.open Selected node or relation (if any)
 * @param {(item: Object|null) => void} options.select Selects a node or relation, or nothing
 * @param {Object} options.rename Inline rename gesture
 * @param {(id: string) => void} options.addNext Adds a step after a node, then selects and renames it
 * @param {(parent: string|null) => void} options.addAlone Adds a node without relations in a
 * subgraph (if any), then selects and renames it
 * @param {boolean} options.showsHelp Whether the list of shortcuts is shown
 * @param {() => void} options.toggleHelp Shows or hides the list of shortcuts
 * @param {() => void} options.fit Zooms to fit the whole diagram
 * @param {{source: string, target: string, movingEdgeId?: string}|null} options.connecting Relation whose target is
 * being picked (if any)
 * @param {(id: string) => void} options.group Puts a node or subgraph in a new subgraph and renames
 * it
 * @param {(connecting: Object|null) => void} options.setConnecting Starts, moves or stops picking
 * the target of a relation
 * @param {string|null} options.notice Message that says why a key did nothing (if shown)
 * @param {(text: string) => void} options.showNotice Shows such a message
 * @param {() => void} options.hideNotice Takes the message away
 * @returns {void}
 */
export function useKeyboardEditing(options) {
  // The listener reads the latest options, so it doesn't need to be added again on every render.
  const latest = useRef(options);
  latest.current = options;
  const isEditable = !!options.editing;

  useEffect(() => {
    if (!isEditable) return undefined;
    const onKeyDown = (event) => {
      if (isTyping(event.target)) return;
      if (isTypedForNothing(event, latest.current)) {
        event.preventDefault();
        return;
      }
      if (latest.current.connecting) {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        handleConnecting(event, latest.current);
        return;
      }
      const {
        editing,
        graph,
        drawn,
        open,
        select,
        rename,
        addNext,
        addAlone,
        showsHelp,
        toggleHelp,
        fit,
      } = latest.current;
      const key = keyAction(event, open?.kind ?? null);
      if (!key) return;
      if (key.action === "addAlone" && !editing.rules.addsAlone) return;
      event.preventDefault();
      const node =
        open?.kind === "node" && graph.nodes.find((n) => n.id === open.id);
      const index = Number(key.key) - 1;

      switch (key.action) {
        case "move": {
          // Shift moves between relations, without it between nodes.
          const direction = DIRECTIONS[key.key];
          const from = open && lookFrom(drawn, open);
          if (key.shift) {
            const id = from
              ? nearestLineInDirection(
                  relationLines(drawn),
                  from,
                  direction,
                  open.id,
                )
              : drawn.edges[0]?.id;
            if (id) select({ kind: "edge", id });
            return;
          }
          const id = from
            ? nearestInDirection(drawn.nodes, from, direction, open.id)
            : drawn.nodes[0]?.id;
          if (id) select({ kind: "node", id });
          return;
        }
        case "rename":
          // A start, an end, a choice, a fork and a join have no label to edit.
          if (!hidesLabel(node)) rename.send({ type: "open", target: open });
          return;
        case "connect": {
          // A flowchart Start has room for only one relation. Pick up its existing end.
          if (node?.role === "Start") {
            const outgoing = graph.edges.filter(
              (edge) => edge.source === open.id,
            );
            if (outgoing.length === 1) {
              const { id, source, target: original } = outgoing[0];
              // An arrow can point to a subgraph, but the keyboard picks nodes.
              const target = drawn.nodes.some((n) => n.id === original)
                ? original
                : firstTarget(drawn, source);
              if (!target) return;
              latest.current.setConnecting({
                source,
                target,
                movingEdgeId: id,
              });
              return;
            }
          }
          const target = firstTarget(drawn, open.id);
          if (target) latest.current.setConnecting({ source: open.id, target });
          return;
        }
        case "addNext": {
          // With Shift, a diagram type with nodes next to each other adds one next to the node.
          const sibling = key.shift && editing.rules.sibling?.(graph, open.id);
          if (sibling) addNext(sibling.source, null, { index: sibling.index });
          else if (canAddNodeFrom(graph, open.id)) addNext(open.id);
          else latest.current.showNotice(NO_NEXT_NODE);
          return;
        }
        case "addAlone":
          addAlone(open?.id ?? null);
          return;
        case "pick": {
          // What a number picks depends on the diagram type.
          const edge =
            open.kind === "edge" && graph.edges.find((e) => e.id === open.id);
          const command =
            open.kind === "subgraph"
              ? subgraphDirectionPick(open.id, index)
              : open.kind === "node"
                ? editing.rules.pickForNode(graph, open.id, index)
                : edge && editing.rules.pickForEdge(edge, index);
          if (command) editing.apply(command);
          return;
        }
        case "group":
          if (editing.rules.editsSubgraphs && !editing.rules.fixedParents)
            latest.current.group(open.id);
          return;
        case "cycleClass":
          if (editing.rules.hasNoClasses) return;
          if (open.kind === "subgraph") {
            const subgraph = graph.subgraphs?.find((s) => s.id === open.id);
            editing.apply({
              kind: "setSubgraphClass",
              subgraph: open.id,
              className: cycledClass(
                graph.classDefs ?? [],
                subgraph?.className ?? null,
                key.shift,
              ),
            });
            return;
          }
          editing.apply({
            kind: "setNodeClass",
            node: open.id,
            className: cycledClass(
              graph.classDefs ?? [],
              node?.className ?? null,
              key.shift,
            ),
          });
          return;
        case "delete":
          if (open.kind === "subgraph") {
            if (editing.rules.fixedParents) return;
            editing.apply({ kind: "ungroupSubgraph", subgraph: open.id });
            select(null);
            return;
          }
          if (open.kind === "node") {
            const after = selectionAfterNodeDelete(graph, open.id);
            editing.apply({
              kind: editing.rules.removal?.node ?? "deleteNode",
              node: open.id,
            });
            select(after);
            return;
          }
          {
            if (!confirmEdgeDelete(graph)) return;
            const after = selectionAfterEdgeDelete(graph, open.id);
            editing.apply({ kind: "deleteEdge", edge: open.id });
            select(after);
          }
          return;
        case "deselect":
          if (showsHelp) toggleHelp();
          else select(null);
          return;
        case "help":
          toggleHelp();
          return;
        case "fit":
          fit();
          return;
        default:
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isEditable]);
}

/** Confirms removing a model relation across all views
 * @param {Object} graph Active view
 * @returns {boolean}
 */
export function confirmEdgeDelete(graph) {
  return (
    !graph.can?.confirmEdgeDelete ||
    window.confirm("Delete this relationship from the model in every view?")
  );
}
