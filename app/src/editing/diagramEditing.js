import {
  CLASS_NODE_TYPE,
  CLASS_RELATIONS,
  NOTE_LINK,
  STEREOTYPES,
  nextClassId,
} from "../domain/classDiagram";
import { PICKABLE_NODE_TYPES, PICKABLE_RELATIONS } from "../domain/flowchart";
import {
  BRANCH,
  branchIds,
  MINDMAP_NODE_TYPES,
  mindmapTree,
  newIdeaLabel,
  PICKABLE_MINDMAP_TYPES,
  plainText,
} from "../domain/mindmap";
import {
  isStateNode,
  nextStateId,
  PICKABLE_STATE_TYPES,
  STATE_NODE_TYPES,
  TRANSITION,
} from "../domain/stateDiagram";
import { nextNodeId } from "./applyEditToGraph";
import { canSetNodeType } from "./rules/canSetNodeType";

/**
 * How editing works in a flowchart
 *
 * New steps are processes joined by a flow. The number keys pick a node type or a relation.
 */
const FLOWCHART = {
  relation: "arrow",
  // Subgraphs can be created, renamed, styled, moved and removed.
  editsSubgraphs: true,
  newNode: (nodes) => ({ id: nextNodeId(nodes) }),
  pickForNode: (graph, id, index) => {
    const type = PICKABLE_NODE_TYPES[index];
    if (!type || !canSetNodeType(graph, id, type)) return null;
    return { kind: "setNodeType", node: id, type };
  },
  pickForEdge: (edge, index) => {
    const relation = PICKABLE_RELATIONS[index]?.key;
    return relation
      ? { kind: "setEdgeRelation", edge: edge.id, relation }
      : null;
  },
};

/**
 * How editing works in a class diagram
 *
 * New classes are empty and joined by an association. The number keys pick a stereotype of a
 * class, the first one removing it, or a relation. A note, a lollipop interface and their links
 * have nothing to pick.
 */
const CLASS = {
  relation: "association",
  newNode: (nodes) => {
    const id = nextClassId(nodes);
    return {
      id,
      fields: {
        label: id,
        type: CLASS_NODE_TYPE,
        role: null,
        generic: null,
        annotations: [],
        attributes: [],
        methods: [],
      },
    };
  },
  pickForNode: (graph, id, index) => {
    const node = graph.nodes.find((n) => n.id === id);
    if (node?.type !== CLASS_NODE_TYPE || index > STEREOTYPES.length)
      return null;
    const annotations = index === 0 ? [] : [STEREOTYPES[index - 1]];
    return { kind: "setClassAnnotations", node: id, annotations };
  },
  pickForEdge: (edge, index) => {
    const relation = CLASS_RELATIONS[index]?.key;
    if (
      !relation ||
      edge.relation === NOTE_LINK ||
      edge.relation === "lollipop"
    )
      return null;
    return { kind: "setEdgeRelation", edge: edge.id, relation };
  },
};

/**
 * How editing works in a mindmap
 *
 * New nodes are plain ideas under the selected node, or next to it with Shift. The number keys
 * pick a node's shape. Branches have nothing to pick. A dragged branch dropped onto an idea goes
 * under that idea.
 */
const MINDMAP = {
  relation: BRANCH,
  newNode: (nodes) => {
    const label = newIdeaLabel(nodes);
    return {
      id: plainText(label),
      fields: { label, type: MINDMAP_NODE_TYPES.Plain },
    };
  },
  sibling: (graph, id) => {
    const tree = mindmapTree(graph);
    const parent = tree.parentOf.get(id);
    if (parent === undefined) return null;
    return {
      source: parent,
      index: tree.childrenOf(parent).indexOf(id) + 1,
    };
  },
  pickForNode: (graph, id, index) => {
    const type = PICKABLE_MINDMAP_TYPES[index];
    return type ? { kind: "setNodeType", node: id, type } : null;
  },
  pickForEdge: () => null,
  // A branch dropped onto an idea goes under it. The ideas of the branch itself don't count.
  dropTargets: (graph, positioned, nodeId) => {
    const branch = new Set(branchIds(graph, nodeId));
    return {
      boxes: positioned.nodes
        .filter((box) => !branch.has(box.id))
        .map((box) => ({
          ...box,
          x: box.x - DROP_MARGIN,
          y: box.y - DROP_MARGIN,
          width: box.width + 2 * DROP_MARGIN,
          height: box.height + 2 * DROP_MARGIN,
        })),
      placeOf: (layoutGraph, id) =>
        mindmapTree(layoutGraph).parentOf.get(id) ?? null,
    };
  },
};

/**
 * How editing works in a state diagram
 *
 * New states are plain states joined by a transition. Composite states and their regions are
 * subgraphs. The number keys pick the kind of a state, which a start or an end doesn't have, and
 * transitions have nothing to pick.
 */
const STATE = {
  relation: TRANSITION,
  editsSubgraphs: true,
  subgraphName: "composite state",
  newNode: (nodes) => {
    const id = nextStateId({ nodes });
    return {
      id,
      fields: { label: id, type: STATE_NODE_TYPES.State, role: null },
    };
  },
  pickForNode: (graph, id, index) => {
    const node = graph.nodes.find((n) => n.id === id);
    const type = PICKABLE_STATE_TYPES[index];
    if (!type || !PICKABLE_STATE_TYPES.includes(node?.type)) return null;
    return isStateNode(node) ? { kind: "setNodeType", node: id, type } : null;
  },
  pickForEdge: () => null,
};

// Room around an idea that still counts as dropping onto it.
const DROP_MARGIN = 10;

const BY_TYPE = {
  Flowchart: FLOWCHART,
  Class: CLASS,
  Mindmap: MINDMAP,
  "State diagram": STATE,
};

/**
 * How editing works in a diagram type, with the relation new relations get, how a new node is
 * made, where a node next to another goes (if the diagram type has such nodes) and what the number
 * keys pick
 *
 * @param {string} type Diagram type
 * @returns {Object|undefined} Undefined for a diagram type that can't be edited
 */
export function diagramEditing(type) {
  return BY_TYPE[type];
}

/**
 * Command that adds a node after another one, made the way the diagram type makes new nodes
 *
 * @param {Object} rules How editing works in the diagram type
 * @param {Object} graph Graph the node is added to
 * @param {string} source Node the new node comes after
 * @returns {{kind: "addNodeFrom", source: string, id: string, fields?: Object, relation: string}}
 */
export function newNodeCommand(rules, graph, source) {
  return {
    kind: "addNodeFrom",
    source,
    relation: rules.relation,
    ...rules.newNode(graph.nodes),
  };
}

/**
 * Command with the diagram type's relation filled in for a new relation that has none
 *
 * @param {Object} rules How editing works in the diagram type
 * @param {Object} command Edit command
 * @returns {Object}
 */
export function withDefaultRelation(rules, command) {
  const adds = command.kind === "addEdge" || command.kind === "addNodeFrom";
  if (!adds || command.relation) return command;
  return { ...command, relation: rules.relation };
}
