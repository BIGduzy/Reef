import { takeChange } from "../domain/diff";
import { NODE_TYPES } from "../domain/flowchart/nodeTypes";
import { canSetNodeType } from "./rules/canSetNodeType";
import {
  afterEdgeDelete,
  afterNodeDelete,
  applyClassEdit,
  isClass,
  isInterface,
  renameClass,
  renameInterface,
} from "./classEdits";
import { applyMindmapEdit } from "./mindmapEdits";
import { applyStateEdit } from "./stateEdits";
import { applySubgraphEdit } from "./subgraphEdits";

/**
 * Node id that isn't taken yet, such as Node4
 *
 * @param {Object[]} nodes Nodes in the graph
 * @returns {string}
 */
export function nextNodeId(nodes) {
  const existing = new Set(nodes.map((n) => n.id));
  let i = nodes.length + 1;
  while (existing.has(`Node${i}`)) i++;
  return `Node${i}`;
}

/**
 * Edge id that isn't taken yet, such as Edge4
 *
 * @param {Object[]} edges Edges in the graph
 * @returns {string}
 */
function nextEdgeId(edges) {
  const existing = new Set(edges.map((e) => e.id));
  let i = edges.length + 1;
  while (existing.has(`Edge${i}`)) i++;
  return `Edge${i}`;
}

/**
 * Class name that isn't taken yet, such as Class3
 *
 * @param {Object[]} classDefs Class definitions in the graph
 * @returns {string}
 */
export function nextClassName(classDefs) {
  const existing = new Set(classDefs.map((c) => c.name));
  let i = classDefs.length + 1;
  while (existing.has(`Class${i}`)) i++;
  return `Class${i}`;
}

// A class's border is its fill darkened by this factor.
const BORDER_DARKEN_FACTOR = 0.6;

/**
 * Darkens a hex color such as #dbe9ff by multiplying each channel by a factor
 *
 * @param {string} hex Color to darken
 * @param {number} [factor] Factor to multiply each channel by
 * @returns {string} The darkened hex color
 */
function darkenHex(hex, factor = BORDER_DARKEN_FACTOR) {
  const channel = (i) =>
    Math.round(parseInt(hex.slice(i, i + 2), 16) * factor)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

// Style a new class starts with.
const NEW_CLASS_FILL = "#dbe9ff";
const NEW_CLASS_STYLE = {
  fill: NEW_CLASS_FILL,
  stroke: darkenHex(NEW_CLASS_FILL),
  color: "#0b2436",
};

const mapNodes = (graph, id, change) =>
  graph.nodes.map((n) => (n.id === id ? { ...n, ...change } : n));
const mapEdges = (graph, id, change) =>
  graph.edges.map((e) => (e.id === id ? { ...e, ...change } : e));

/**
 * Graph with a node moved into a subgraph, or to the top, and placed among the nodes there
 *
 * The node is placed before another node, or after the last node in its new subgraph. The order of
 * the nodes is the order they're written in, which the layout follows.
 *
 * @param {Object} graph Graph the node is in
 * @param {{node: string, parent: string|null, before: string|null}} command Node to move, the
 * subgraph to move it into (null for the top), and the node to place it before (null for last)
 * @returns {Object}
 */
function moveNode(graph, { node, parent, before }) {
  const moved = graph.nodes.find((n) => n.id === node);
  const hasParent =
    parent === null || (graph.subgraphs ?? []).some((s) => s.id === parent);
  if (!moved || !hasParent || before === node) return graph;
  const nodes = graph.nodes.filter((n) => n.id !== node);
  const placed = { ...moved, parent };
  let at = before ? nodes.findIndex((n) => n.id === before) : -1;
  if (at === -1) {
    const lastSibling = nodes.findLastIndex(
      (n) => (n.parent ?? null) === parent,
    );
    at = lastSibling === -1 ? nodes.length : lastSibling + 1;
  }
  nodes.splice(at, 0, placed);
  return { ...graph, nodes };
}

/**
 * Applies an edit command to a graph
 *
 * A command is plain data with a kind and the fields that kind needs. The graph passed in stays
 * unchanged. Deleting a node also deletes its relations. Renaming a class renames it on every node
 * using it, and deleting a class removes it from those nodes. A class's border always follows its
 * fill. Adding a node from a source adds a new step in the source's subgraph (if any), with a
 * relation to it from that source. Throws for an unknown command kind.
 *
 * @param {Object} graph Graph to edit
 * @param {Object} command Edit command to apply
 * @returns {Object} The edited graph
 */
export function applyEditToGraph(graph, command) {
  const classEdited = applyClassEdit(graph, command);
  if (classEdited) return classEdited;
  const mindmapEdited = applyMindmapEdit(graph, command);
  if (mindmapEdited) return mindmapEdited;
  const stateEdited = applyStateEdit(graph, command);
  if (stateEdited) return stateEdited;
  const subgraphEdited = applySubgraphEdit(graph, command);
  if (subgraphEdited) return subgraphEdited;
  switch (command.kind) {
    case "takeChange":
      return takeChange(graph, command.incoming, command.change);

    // A type whose role the node's relations don't fit is refused.
    case "setNodeType":
      if (!canSetNodeType(graph, command.node, command.type)) return graph;
      return {
        ...graph,
        nodes: mapNodes(graph, command.node, { type: command.type }),
      };

    // A class is renamed, so its id can follow the new name.
    case "setNodeLabel": {
      const node = graph.nodes.find((n) => n.id === command.node);
      if (isClass(node)) return renameClass(graph, command.node, command.label);
      if (isInterface(node))
        return renameInterface(graph, command.node, command.label);
      return {
        ...graph,
        nodes: mapNodes(graph, command.node, { label: command.label }),
      };
    }

    case "setNodeClass":
      return {
        ...graph,
        nodes: mapNodes(graph, command.node, { className: command.className }),
      };

    case "deleteNode":
      return afterNodeDelete(
        {
          ...graph,
          nodes: graph.nodes.filter((n) => n.id !== command.node),
          edges: graph.edges.filter(
            (e) => e.source !== command.node && e.target !== command.node,
          ),
        },
        command.node,
      );

    case "addNodeFrom": {
      const id = command.id ?? nextNodeId(graph.nodes);
      // The new step goes into the subgraph it was placed in, or the one its source is in.
      const sourceParent =
        command.parent !== undefined
          ? command.parent
          : graph.nodes.find((node) => node.id === command.source)?.parent;
      return {
        ...graph,
        nodes: [
          ...graph.nodes,
          {
            id,
            label: "New step",
            type: NODE_TYPES.Process,
            style: null,
            className: null,
            ...command.fields,
            ...(sourceParent && { parent: sourceParent }),
          },
        ],
        edges: [
          ...graph.edges,
          {
            id: nextEdgeId(graph.edges),
            source: command.source,
            target: id,
            relation: command.relation ?? "arrow",
            label: null,
          },
        ],
      };
    }

    case "moveNode":
      return moveNode(graph, command);

    case "addEdge":
      return {
        ...graph,
        edges: [
          ...graph.edges,
          {
            id: nextEdgeId(graph.edges),
            source: command.source,
            target: command.target,
            relation: command.relation ?? "arrow",
            label: null,
          },
        ],
      };

    case "setEdgeLabel":
      return {
        ...graph,
        edges: mapEdges(graph, command.edge, { label: command.label }),
      };

    case "setEdgeEndpoints":
      return {
        ...graph,
        edges: mapEdges(graph, command.edge, {
          source: command.source,
          target: command.target,
        }),
      };

    case "setEdgeRelation":
      return {
        ...graph,
        edges: mapEdges(graph, command.edge, { relation: command.relation }),
      };

    case "deleteEdge":
      return afterEdgeDelete(
        {
          ...graph,
          edges: graph.edges.filter((e) => e.id !== command.edge),
        },
        graph.edges.find((e) => e.id === command.edge),
      );

    case "addClass":
      return {
        ...graph,
        classDefs: [
          ...graph.classDefs,
          { name: command.name, style: NEW_CLASS_STYLE },
        ],
      };

    case "setClassStyle":
      return {
        ...graph,
        classDefs: graph.classDefs.map((c) =>
          c.name === command.name
            ? {
                ...c,
                // Other style properties of the class stay as they are.
                style: {
                  ...c.style,
                  fill: command.fill,
                  stroke: darkenHex(command.fill),
                  ...(command.color && { color: command.color }),
                },
              }
            : c,
        ),
      };

    case "renameClass":
      return {
        ...graph,
        classDefs: graph.classDefs.map((c) =>
          c.name === command.from ? { ...c, name: command.to } : c,
        ),
        nodes: graph.nodes.map((n) =>
          n.className === command.from ? { ...n, className: command.to } : n,
        ),
      };

    case "deleteClass":
      return {
        ...graph,
        classDefs: graph.classDefs.filter((c) => c.name !== command.name),
        nodes: graph.nodes.map((n) =>
          n.className === command.name ? { ...n, className: null } : n,
        ),
      };

    default:
      throw new Error(`Unknown edit command: ${command.kind}`);
  }
}
