import { NOTE_LINK, NOTE_NODE_TYPE } from "../domain/classDiagram";
import {
  isStartOrEnd,
  isStateNode,
  nextStateNoteId,
  scopeEndpointId,
  STATE_NODE_TYPES,
  STATE_ROLES,
  TRANSITION,
} from "../domain/stateDiagram";

// A state's id is written bare, so only a name of word characters can be its id.
const PLAIN_STATE_NAME = /^[A-Za-z_]\w*$/;

/**
 * Scope a node or subgraph is in
 *
 * @param {Object} graph Graph model
 * @param {string} id Node or subgraph
 * @returns {string|null}
 */
function scopeOf(graph, id) {
  const node = graph.nodes.find((n) => n.id === id);
  if (node) return node.parent ?? null;
  return (graph.subgraphs ?? []).find((s) => s.id === id)?.parent ?? null;
}

/**
 * Graph with a state renamed, as typed
 *
 * A name that can be written as a plain id and isn't taken becomes the state's id too, so its
 * transitions and notes follow it. Any other name is only its label.
 *
 * @param {Object} graph Graph model
 * @param {string} id State to rename
 * @param {string} typed Name as typed
 * @returns {Object}
 */
function renameState(graph, id, typed) {
  const name = typed.trim();
  if (!name) return graph;
  const isTaken = [...graph.nodes, ...(graph.subgraphs ?? [])].some(
    (item) => item.id === name && item.id !== id,
  );
  if (!PLAIN_STATE_NAME.test(name) || isTaken)
    return {
      ...graph,
      nodes: graph.nodes.map((n) => (n.id === id ? { ...n, label: name } : n)),
    };
  const renamed = (other) => (other === id ? name : other);
  return {
    ...graph,
    nodes: graph.nodes.map((n) => {
      if (n.id === id) return { ...n, id: name, label: name };
      if (n.attachedTo === id) return { ...n, attachedTo: name };
      return n;
    }),
    edges: graph.edges.map((e) => ({
      ...e,
      source: renamed(e.source),
      target: renamed(e.target),
    })),
  };
}

/**
 * Graph with a transition between a state and the start or end of its scope, which is added when
 * the scope has none yet
 *
 * @param {Object} graph Graph model
 * @param {string} state State or composite state
 * @param {"start"|"end"} which Start, for a transition from it, or end, for one to it
 * @returns {Object}
 */
function withScopeEndpoint(graph, state, which) {
  const scope = scopeOf(graph, state);
  const id = scopeEndpointId(scope, which);
  const isStart = which === "start";
  const [source, target] = isStart ? [id, state] : [state, id];
  if (graph.edges.some((e) => e.source === source && e.target === target))
    return graph;
  const hasEndpoint = graph.nodes.some((n) => n.id === id);
  return {
    ...graph,
    nodes: hasEndpoint
      ? graph.nodes
      : [
          ...graph.nodes,
          {
            id,
            label: "",
            type: isStart ? STATE_NODE_TYPES.Start : STATE_NODE_TYPES.End,
            role: isStart ? STATE_ROLES.Start : STATE_ROLES.End,
            style: null,
            ownStyle: null,
            className: null,
            parent: scope,
          },
        ],
    edges: [
      ...graph.edges,
      {
        id: `T_${source}_${target}_0`,
        source,
        target,
        relation: TRANSITION,
        label: null,
      },
    ],
  };
}

/**
 * Graph without the starts and ends that no transition goes from or to any more, since a start or
 * an end is only written in a transition
 *
 * @param {Object} graph Graph model
 * @returns {Object}
 */
function withoutLoneEndpoints(graph) {
  const used = new Set(graph.edges.flatMap((e) => [e.source, e.target]));
  const nodes = graph.nodes.filter((n) => !isStartOrEnd(n) || used.has(n.id));
  return nodes.length === graph.nodes.length ? graph : { ...graph, nodes };
}

/**
 * Graph without a node, its transitions and the notes on it
 *
 * @param {Object} graph Graph model
 * @param {string} id Node to delete
 * @returns {Object}
 */
function deleteState(graph, id) {
  const gone = new Set([
    id,
    ...graph.nodes.filter((n) => n.attachedTo === id).map((n) => n.id),
  ]);
  return withoutLoneEndpoints({
    ...graph,
    nodes: graph.nodes.filter((n) => !gone.has(n.id)),
    edges: graph.edges.filter(
      (e) => !gone.has(e.source) && !gone.has(e.target),
    ),
  });
}

/**
 * Edits a state diagram command applies (if the command is one of them)
 *
 * - `setNodeLabel` renames a state, its id following a plain name that is free. A start, an end, a
 *   choice, a fork and a join have no label.
 * - `addScopeStart` adds a transition to `node` from the start of its scope, and `addScopeEnd` one
 *   from it to the end of its scope.
 * - `addStateNote` adds a note with `text` to the right of `node`, and `setNotePosition` puts a
 *   note on the `left of` or `right of` its state.
 * - `deleteNode` also deletes the notes on the state.
 *
 * A start or an end that no transition goes from or to any more is deleted with it.
 *
 * @param {Object} graph Graph model
 * @param {Object} command Edit command
 * @returns {Object|null} The edited graph, or null when the command isn't a state diagram edit
 */
export function applyStateEdit(graph, command) {
  const node = graph.nodes.find((n) => n.id === command.node);
  switch (command.kind) {
    case "setNodeLabel":
      if (!isStateNode(node)) return null;
      if (node.type !== STATE_NODE_TYPES.State) return graph;
      return renameState(graph, command.node, command.label);

    case "addScopeStart":
      return withScopeEndpoint(graph, command.node, "start");

    case "addScopeEnd":
      return withScopeEndpoint(graph, command.node, "end");

    case "addStateNote": {
      const id = nextStateNoteId(graph.nodes, command.node);
      return {
        ...graph,
        nodes: [
          ...graph.nodes,
          {
            id,
            label: command.text,
            type: NOTE_NODE_TYPE,
            role: null,
            attachedTo: command.node,
            position: "right of",
            style: null,
            className: null,
            parent: scopeOf(graph, command.node),
          },
        ],
        edges: [
          ...graph.edges,
          {
            id: `${NOTE_LINK}_${id}`,
            source: id,
            target: command.node,
            relation: NOTE_LINK,
            label: null,
          },
        ],
      };
    }

    case "setNotePosition":
      return {
        ...graph,
        nodes: graph.nodes.map((n) =>
          n.id === command.node ? { ...n, position: command.position } : n,
        ),
      };

    case "deleteNode":
      if (!isStateNode(node)) return null;
      return deleteState(graph, command.node);

    case "deleteEdge": {
      const edge = graph.edges.find((e) => e.id === command.edge);
      const ends = graph.nodes.filter(
        (n) => n.id === edge?.source || n.id === edge?.target,
      );
      if (!ends.some(isStartOrEnd)) return null;
      return withoutLoneEndpoints({
        ...graph,
        edges: graph.edges.filter((e) => e.id !== command.edge),
      });
    }

    default:
      return null;
  }
}
