import { wrapped } from "../geometry/wrapped";

// Node types of a C4 diagram, one for each level of abstraction. A system, a container or a
// component can also be a database or a queue, and any of them can be external.
export const C4_NODE_TYPES = {
  Person: "Person",
  System: "System",
  Container: "Container",
  Component: "Component",
};

// Node types the element inspector offers, in its order.
export const PICKABLE_C4_TYPES = Object.values(C4_NODE_TYPES);

// Colors an element is drawn with unless it has its own, by node type, those of the C4 model. An
// external element has the gray ones.
const C4_COLORS = {
  Person: { fill: "#08427b", color: "#ffffff" },
  System: { fill: "#1168bd", color: "#ffffff" },
  Container: { fill: "#2e78c2", color: "#ffffff" },
  Component: { fill: "#85bbf0", color: "#1a2630" },
};
const EXTERNAL_C4_COLORS = {
  Person: { fill: "#5a5a5a", color: "#ffffff" },
  System: { fill: "#6b6b6b", color: "#ffffff" },
  Container: { fill: "#6b6b6b", color: "#ffffff" },
  Component: { fill: "#6b6b6b", color: "#ffffff" },
};

// Most characters on a line below the title of a boundary.
const BOUNDARY_LINE_CHARACTERS = 36;

// Kinds of store a system, a container or a component can be.
export const C4_STORES = [
  { store: "db", name: "Database" },
  { store: "queue", name: "Queue" },
];

// Kinds of C4 diagram by the header they are written with. Each has the type a new element gets and
// the boundary a new boundary is, one level above it. Every kind can hold every element.
export const C4_KINDS = [
  {
    kind: "C4Context",
    name: "Context",
    element: C4_NODE_TYPES.System,
    boundary: "Enterprise_Boundary",
  },
  {
    kind: "C4Container",
    name: "Container",
    element: C4_NODE_TYPES.Container,
    boundary: "System_Boundary",
  },
  {
    kind: "C4Component",
    name: "Component",
    element: C4_NODE_TYPES.Component,
    boundary: "Container_Boundary",
  },
  {
    kind: "C4Dynamic",
    name: "Dynamic",
    element: C4_NODE_TYPES.Container,
    boundary: "Container_Boundary",
  },
  {
    kind: "C4Deployment",
    name: "Deployment",
    element: C4_NODE_TYPES.Container,
    boundary: "Deployment_Node",
  },
];

// Boundaries and deployment nodes by the macro they are written with. A boundary with a type of its
// own shows its name, and the others the type or technology they are given.
export const C4_BOUNDARIES = {
  Enterprise_Boundary: { name: "Enterprise", type: "ENTERPRISE" },
  System_Boundary: { name: "System", type: "SYSTEM" },
  Container_Boundary: { name: "Container", type: "CONTAINER" },
  Boundary: { name: "Boundary", type: null },
  Deployment_Node: { name: "Node", type: null, nodeKind: "node" },
  Node: { name: "Node", type: null, nodeKind: "node" },
  Node_L: { name: "Node", type: null, nodeKind: "nodeL" },
  Node_R: { name: "Node", type: null, nodeKind: "nodeR" },
};

// Boundaries the boundary inspector offers, in its order.
export const PICKABLE_C4_BOUNDARIES = [
  "Enterprise_Boundary",
  "System_Boundary",
  "Container_Boundary",
  "Boundary",
  "Deployment_Node",
];

// Mermaid's kind of relation for each macro a relation is written with. The first macro of a kind is
// the one a new relation of that kind gets.
export const C4_RELATION_MACROS = {
  Rel: "rel",
  RelIndex: "rel",
  BiRel: "birel",
  Rel_Up: "rel_u",
  Rel_U: "rel_u",
  Rel_Down: "rel_d",
  Rel_D: "rel_d",
  Rel_Left: "rel_l",
  Rel_L: "rel_l",
  Rel_Right: "rel_r",
  Rel_R: "rel_r",
  Rel_Back: "rel_b",
};

// Every word a statement of a C4 diagram can start with, besides those other diagrams have too.
export const C4_STATEMENTS = [
  ...PICKABLE_C4_TYPES.flatMap((type) =>
    ["", "Db", "Queue"]
      .filter((store) => !store || type !== C4_NODE_TYPES.Person)
      .flatMap((store) => [`${type}${store}`, `${type}${store}_Ext`]),
  ),
  ...Object.keys(C4_BOUNDARIES),
  ...Object.keys(C4_RELATION_MACROS),
  "UpdateElementStyle",
  "UpdateRelStyle",
  "UpdateLayoutConfig",
];

// Elements and boundaries without relations next to each other in a row, unless the diagram says
// otherwise, as in Mermaid.
export const SHAPES_IN_ROW = 4;
export const BOUNDARIES_IN_ROW = 2;

// Relations of a C4 diagram. A relation has its arrow at the end it points to, and one written with
// Rel_Back only at its start. A relation in both directions has an arrow at each end.
export const C4_RELATION = "c4Relation";
export const C4_BACK_RELATION = "c4BackRelation";

/**
 * Whether a node is an element of a C4 diagram
 *
 * @param {Object} [node] Node of a graph model (if any)
 * @returns {boolean}
 */
export function isC4Element(node) {
  return !!node && node.type in C4_NODE_TYPES;
}

/**
 * Colors an element is drawn with when it has none of its own
 *
 * @param {Object} node Element of a C4 diagram
 * @returns {{fill: string, color: string}}
 */
export function c4Colors({ type, external }) {
  return (external ? EXTERNAL_C4_COLORS : C4_COLORS)[type];
}

/**
 * Whether elements of a type are written with a technology, which containers and components are
 *
 * @param {string} type Node type
 * @returns {boolean}
 */
export function takesTechnology(type) {
  return type === C4_NODE_TYPES.Container || type === C4_NODE_TYPES.Component;
}

/**
 * Whether a boundary shows a type or technology it is given, which a boundary with a type of its own
 * doesn't
 *
 * @param {string} boundary Macro the boundary is written with
 * @returns {boolean}
 */
export function takesBoundaryType(boundary) {
  return !C4_BOUNDARIES[boundary]?.type;
}

/**
 * Whether a boundary is a deployment node
 *
 * @param {string} boundary Macro the boundary is written with
 * @returns {boolean}
 */
export function isDeploymentNode(boundary) {
  return !!C4_BOUNDARIES[boundary]?.nodeKind;
}

/**
 * Details of a kind of C4 diagram, those of a context diagram for one that isn't known
 *
 * @param {string} [kind] Header of the diagram (if any)
 * @returns {Object}
 */
export function c4KindOf(kind) {
  return C4_KINDS.find((k) => k.kind === kind) ?? C4_KINDS[0];
}

/**
 * Text as it is shown, without the backticks around text written as Markdown
 *
 * @param {string} text Text as written
 * @returns {string}
 */
export function shownC4Text(text) {
  return text.match(/^`([^`]*)`$/)?.[1] ?? text;
}

/**
 * Type line of an element, such as [Person] or [Container: Java]
 *
 * @param {Object} node Element of a C4 diagram
 * @returns {string}
 */
export function elementTypeText({ type, technology, kindName }) {
  if (kindName)
    return technology
      ? `[${kindName}: ${shownC4Text(technology)}]`
      : `[${kindName}]`;
  const name = type === C4_NODE_TYPES.System ? "Software System" : type;
  return technology && takesTechnology(type)
    ? `[${name}: ${shownC4Text(technology)}]`
    : `[${name}]`;
}

/**
 * Type line of a boundary, such as [System] or [Node: Ubuntu 24.04] (if it has one)
 *
 * @param {Object} subgraph Subgraph of a graph model
 * @returns {string|null}
 */
export function boundaryTypeText({ boundary, technology, kindName }) {
  if (kindName) return elementTypeText({ kindName, technology });
  const details = C4_BOUNDARIES[boundary];
  if (!details) return null;
  if (details.type) return `[${details.name}]`;
  if (details.nodeKind)
    return technology ? `[Node: ${shownC4Text(technology)}]` : "[Node]";
  return technology ? `[${shownC4Text(technology)}]` : null;
}

/**
 * Lines a boundary shows below its label, which are its type and its description (if any), wrapped
 *
 * @param {Object} subgraph Subgraph of a graph model
 * @returns {string[]}
 */
export function boundaryLines(subgraph) {
  if (!subgraph.boundary) return [];
  return [
    boundaryTypeText(subgraph),
    subgraph.description && shownC4Text(subgraph.description),
  ]
    .filter(Boolean)
    .flatMap((text) => wrapped(text, BOUNDARY_LINE_CHARACTERS).split("\n"));
}

/**
 * Ids of every element and boundary
 *
 * @param {Object} graph Graph model
 * @returns {Set<string>}
 */
function takenIds(graph) {
  return new Set([
    ...graph.nodes.map((n) => n.id),
    ...(graph.subgraphs ?? []).map((s) => s.id),
  ]);
}

/**
 * Id of a relation, from its ends and its place among the relations between them
 *
 * @param {Object[]} edges Relations of the diagram, in their order
 * @param {Object} edge Relation to get the id of
 * @returns {string}
 */
export function relationId(edges, edge) {
  const { source, target } = edge;
  const pair = edges.filter((e) => e.source === source && e.target === target);
  return `Rel_${source}_${target}_${pair.indexOf(edge)}`;
}

/**
 * First id that isn't taken, the one asked for or that one with a number from 2 after it
 *
 * @param {Set<string>} taken Ids that are taken
 * @param {string} id Id to use when it is free
 * @returns {string}
 */
export function freeId(taken, id) {
  if (!taken.has(id)) return id;
  let n = 2;
  while (taken.has(`${id}${n}`)) n++;
  return `${id}${n}`;
}

/**
 * Id of a new element that no element or boundary has yet, such as newSystem or newSystem2
 *
 * @param {Object} graph Graph model
 * @param {string} type Node type of the element
 * @returns {string}
 */
export function nextElementId(graph, type) {
  return freeId(takenIds(graph), `new${type}`);
}

/**
 * Whether an id is one a new element gets, which nobody has picked
 *
 * @param {string} id Id of an element
 * @returns {boolean}
 */
export function isNewElementId(id) {
  return /^new(Person|System|Container|Component)\d*$/.test(id);
}

/**
 * Word of a label as it is written in an id, with a capital or without one
 *
 * Capitals inside a word stay, except in a word that is all capitals, such as API.
 *
 * @param {string} word Word of letters and digits
 * @param {boolean} isFirst Whether the id starts with it
 * @returns {string}
 */
function idWord(word, isFirst) {
  const rest = word.slice(1);
  const start = isFirst ? word[0].toLowerCase() : word[0].toUpperCase();
  return start + (word === word.toUpperCase() ? rest.toLowerCase() : rest);
}

/**
 * Id for an element from its label that no element or boundary has yet, such as mailServer for Mail
 * Server
 *
 * @param {Object} graph Graph model
 * @param {string} label Label of the element
 * @returns {string|null} The id, or null for a label without letters or digits to make one from
 */
export function elementIdFor(graph, label) {
  const words = label
    .normalize("NFD")
    .replace(/[\p{M}'’]/gu, "")
    .match(/[A-Za-z0-9]+/g);
  if (!words) return null;
  return freeId(
    takenIds(graph),
    words.map((word, i) => idWord(word, i === 0)).join(""),
  );
}
