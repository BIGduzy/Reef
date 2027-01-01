/**
 * Idle state, with nothing being renamed
 */
export const idle = { state: "idle" };

/**
 * Edit command that commits a typed value for a target, or null when nothing changes
 *
 * @param {Object} target Node, relation or class being renamed
 * @param {string} value Typed value
 * @returns {Object | null}
 */
function renameCommand(target, value) {
  switch (target.kind) {
    case "node":
      return { kind: "setNodeLabel", node: target.id, label: value };
    case "members":
      return {
        kind: "setClassMembers",
        node: target.id,
        compartment: target.part,
        lines: value.split("\n"),
      };
    case "edge":
      return {
        kind: "setEdgeLabel",
        edge: target.id,
        label: value.trim() || null,
      };
    case "title":
      return { kind: "setC4Title", title: value };
    case "subgraph":
      return { kind: "setSubgraphLabel", subgraph: target.id, label: value };
    case "class": {
      const name = value.trim();
      if (!name || name === target.id) return null;
      return { kind: "renameClass", from: target.id, to: name };
    }
    default:
      return null;
  }
}

/**
 * State machine for editing a name in place
 *
 * Edits a node's label, a class's attributes or methods (one member per line), a relation's label
 * or a class name. The states are idle and renaming. The
 * events are these.
 * - `open` starts renaming a `target`, which has a `kind` of "node", "members", "edge", "subgraph",
 *   "class" or "title" and an `id`, and for members the `part`, attributes or methods. The title is
 *   that of the diagram.
 * - `commit` ends renaming with the typed `value`. A node label is set as typed. A relation label
 *   is trimmed, and empty text removes it. A class name is trimmed and only renamed when it isn't
 *   empty and has changed. Does nothing when nothing is being renamed.
 * - `cancel` ends renaming without a change.
 *
 * @param {Object} current Current state
 * @param {Object} event Event to handle
 * @returns {Object} Next state, with the edit command to apply (if any)
 */
export function inlineRename(current, event) {
  switch (event.type) {
    case "open":
      return { state: "renaming", target: event.target };
    case "commit": {
      if (current.state !== "renaming") return current;
      const command = renameCommand(current.target, event.value);
      return command ? { ...idle, command } : idle;
    }
    case "cancel":
      return idle;
    default:
      return current;
  }
}

/**
 * Whether a node, relation or class is being renamed
 *
 * @param {Object} current Current state
 * @param {string} kind Kind of the target, "node", "edge", "class" or "title"
 * @param {string} id Id of the target
 * @returns {boolean}
 */
export function isRenaming(current, kind, id) {
  return (
    current.state === "renaming" &&
    current.target.kind === kind &&
    current.target.id === id
  );
}
