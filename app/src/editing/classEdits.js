import {
  CLASS_NODE_TYPE,
  INTERFACE_NODE_TYPE,
  isPlainClassName,
  NOTE_LINK,
  NOTE_NODE_TYPE,
  splitGeneric,
  writtenMember,
} from "../domain/classDiagram";

/**
 * Graph with one node changed
 *
 * @param {Object} graph Graph model
 * @param {string} id Node to change
 * @param {Object} fields Fields to set on the node
 * @returns {Object}
 */
function withNode(graph, id, fields) {
  return {
    ...graph,
    nodes: graph.nodes.map((n) => (n.id === id ? { ...n, ...fields } : n)),
  };
}

/**
 * Graph with a class renamed, as typed
 *
 * A generic type typed with the name, as Animal<T> or Animal~T~, becomes the class's generic type.
 * A name that can be written as a plain id and isn't taken becomes the class's id too, so the
 * relations and notes that point at the class follow it. Any other name is only shown.
 *
 * @param {Object} graph Graph model
 * @param {string} id Class to rename
 * @param {string} typed Name as typed
 * @returns {Object}
 */
export function renameClass(graph, id, typed) {
  const { name, generic } = splitGeneric(typed);
  if (!name) return graph;
  const isFree = !graph.nodes.some((n) => n.id === name && n.id !== id);
  if (!isPlainClassName(name) || !isFree)
    return withNode(graph, id, { label: name, generic });
  const renamed = (other) => (other === id ? name : other);
  return {
    ...graph,
    nodes: graph.nodes.map((n) => {
      if (n.id === id) return { ...n, id: name, label: name, generic };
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
 * Edits a class diagram command applies (if the command is one of them)
 *
 * - `setClassMembers` sets the `attributes` or `methods` of a class to `lines`, one member each,
 *   without blank lines. A generic type typed in angle brackets is written in tildes.
 * - `setClassAnnotations` sets the stereotypes of a class to `annotations`.
 * - `addNote` adds a note with `text` and id `id`, tied to class `node`.
 * - `setEdgeMultiplicity` sets the multiplicity at the `source` or `target` end of a relation.
 * - `setEdgeSourceRelation` draws a relation's marker at its source end too, as the given
 *   `relation`, or with null only at its target end.
 * - `flipEdge` moves a relation's marker to its other end, so its ends swap with their
 *   multiplicities while the text keeps naming them in the same order.
 *
 * Deleting a note link leaves the note free, and deleting a class leaves its notes free.
 *
 * @param {Object} graph Graph model
 * @param {Object} command Edit command
 * @returns {Object|null} The edited graph, or null when the command isn't a class diagram edit
 */
export function applyClassEdit(graph, command) {
  switch (command.kind) {
    case "setClassMembers": {
      const lines = command.lines
        .map((l) => writtenMember(l.trim()))
        .filter(Boolean);
      return withNode(graph, command.node, { [command.compartment]: lines });
    }

    case "setClassAnnotations":
      return withNode(graph, command.node, {
        annotations: command.annotations,
      });

    case "addNote":
      return {
        ...graph,
        nodes: [
          ...graph.nodes,
          {
            id: command.id,
            label: command.text,
            type: NOTE_NODE_TYPE,
            role: null,
            attachedTo: command.node,
            style: null,
            className: null,
            parent: null,
          },
        ],
        edges: [
          ...graph.edges,
          {
            id: `${NOTE_LINK}_${command.id}`,
            source: command.id,
            target: command.node,
            relation: NOTE_LINK,
            label: null,
          },
        ],
      };

    case "setEdgeMultiplicity": {
      const field =
        command.end === "source" ? "sourceMultiplicity" : "targetMultiplicity";
      return {
        ...graph,
        edges: graph.edges.map((e) =>
          e.id === command.edge
            ? { ...e, [field]: command.value.trim() || null }
            : e,
        ),
      };
    }

    case "setEdgeSourceRelation":
      return {
        ...graph,
        edges: graph.edges.map((e) =>
          e.id === command.edge
            ? { ...e, sourceRelation: command.relation }
            : e,
        ),
      };

    case "flipEdge":
      return {
        ...graph,
        edges: graph.edges.map((e) =>
          e.id === command.edge
            ? {
                ...e,
                source: e.target,
                target: e.source,
                sourceMultiplicity: e.targetMultiplicity ?? null,
                targetMultiplicity: e.sourceMultiplicity ?? null,
                ...(e.sourceRelation && {
                  relation: e.sourceRelation,
                  sourceRelation: e.relation,
                }),
                markerFirst: !e.markerFirst,
              }
            : e,
        ),
      };

    default:
      return null;
  }
}

/**
 * Graph after a relation is deleted, with a note whose link it was left free
 *
 * @param {Object} graph Graph model, after the relation is deleted
 * @param {Object} deleted Relation that was deleted
 * @returns {Object}
 */
export function afterEdgeDelete(graph, deleted) {
  if (deleted?.relation !== NOTE_LINK) return graph;
  return withNode(graph, deleted.source, { attachedTo: null });
}

/**
 * Graph after a node is deleted, with the notes that were tied to it left free and its lollipop
 * interfaces gone with it
 *
 * @param {Object} graph Graph model, after the node is deleted
 * @param {string} id Node that was deleted
 * @returns {Object}
 */
export function afterNodeDelete(graph, id) {
  if (!graph.nodes.some((n) => n.attachedTo === id)) return graph;
  return {
    ...graph,
    nodes: graph.nodes
      .filter((n) => !(n.type === INTERFACE_NODE_TYPE && n.attachedTo === id))
      .map((n) => (n.attachedTo === id ? { ...n, attachedTo: null } : n)),
  };
}

/**
 * Graph with a lollipop interface renamed, as typed
 *
 * An interface is written by its name, so a name that can't be written as a plain id is refused.
 *
 * @param {Object} graph Graph model
 * @param {string} id Interface to rename
 * @param {string} typed Name as typed
 * @returns {Object}
 */
export function renameInterface(graph, id, typed) {
  const name = typed.trim();
  if (!isPlainClassName(name)) return graph;
  return withNode(graph, id, { label: name });
}

/**
 * Whether a node is a lollipop interface
 *
 * @param {Object} [node] Node of a graph model (if any)
 * @returns {boolean}
 */
export function isInterface(node) {
  return node?.type === INTERFACE_NODE_TYPE;
}

/**
 * Whether a node is a class
 *
 * @param {Object} [node] Node of a graph model (if any)
 * @returns {boolean}
 */
export function isClass(node) {
  return node?.type === CLASS_NODE_TYPE;
}
