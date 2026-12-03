// Node types of a state diagram. Every scope, the diagram or a composite state or a concurrent
// region, has a start and an end of its own, both written as [*].
export const STATE_NODE_TYPES = {
  State: "State",
  Start: "Start",
  End: "End",
  Choice: "Choice",
  Fork: "Fork",
  Join: "Join",
};

// Node types the state inspector offers for a state. A start or an end can't become another type.
export const PICKABLE_STATE_TYPES = [
  STATE_NODE_TYPES.State,
  STATE_NODE_TYPES.Choice,
  STATE_NODE_TYPES.Fork,
  STATE_NODE_TYPES.Join,
];

// Relation of a state diagram, a transition from one state to another.
export const TRANSITION = "transition";

// Roles that limit transitions: nothing goes into a start and nothing leaves an end.
export const STATE_ROLES = { Start: "Initial", End: "End" };

// Id of the scope that holds what is at the top of a state diagram.
export const ROOT_SCOPE = "root";

/**
 * Whether a node belongs to a state diagram (other than its notes)
 *
 * @param {Object} [node] Node of a graph model (if any)
 * @returns {boolean}
 */
export function isStateNode(node) {
  return !!node && node.type in STATE_NODE_TYPES;
}

/**
 * Whether a node is a start or an end, which is written as [*]
 *
 * @param {Object} [node] Node of a graph model (if any)
 * @returns {boolean}
 */
export function isStartOrEnd(node) {
  return (
    node?.type === STATE_NODE_TYPES.Start || node?.type === STATE_NODE_TYPES.End
  );
}

/**
 * Id of the start or the end of a scope
 *
 * @param {string|null} scope Composite state or region, or null for the diagram
 * @param {"start"|"end"} which Start or end
 * @returns {string}
 */
export function scopeEndpointId(scope, which) {
  return `${scope ?? ROOT_SCOPE}_${which}`;
}

/**
 * Id of a concurrent region of a composite state, by its number from 1
 *
 * @param {string} composite Composite state
 * @param {number} n Number of the region
 * @returns {string}
 */
export function regionId(composite, n) {
  return `${composite}__region${n}`;
}

/**
 * State id that no node or subgraph has yet, such as NewState or NewState2
 *
 * @param {Object} graph Graph model
 * @returns {string}
 */
export function nextStateId(graph) {
  const taken = new Set([
    ...graph.nodes.map((n) => n.id),
    ...(graph.subgraphs ?? []).map((s) => s.id),
  ]);
  if (!taken.has("NewState")) return "NewState";
  let n = 2;
  while (taken.has(`NewState${n}`)) n++;
  return `NewState${n}`;
}

/**
 * Whether a node of a state diagram is drawn without its label, as a start, an end, a choice, a
 * fork or a join is
 *
 * @param {Object} [node] Node of a graph model (if any)
 * @returns {boolean}
 */
export function hidesLabel(node) {
  return isStateNode(node) && node.type !== STATE_NODE_TYPES.State;
}

/**
 * Id of a new note on a state, such as Idle__note or Idle__note2 when the state has a note already
 *
 * @param {Object[]} nodes Nodes of the graph
 * @param {string} state State the note is on
 * @returns {string}
 */
export function nextStateNoteId(nodes, state) {
  const taken = new Set(nodes.map((n) => n.id));
  if (!taken.has(`${state}__note`)) return `${state}__note`;
  let n = 2;
  while (taken.has(`${state}__note${n}`)) n++;
  return `${state}__note${n}`;
}
