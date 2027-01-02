import { layoutFields } from "../layout";
import { diffItems } from "./textDiff";

// Prefix of the id a removed edge gets in a diff, so it never takes the id of an edge that is still
// there.
export const REMOVED_EDGE_PREFIX = "removed:";

// Graph model with nothing in it, the incoming side of a diagram whose file was deleted.
export const EMPTY_GRAPH = {
  nodes: [],
  edges: [],
  subgraphs: [],
  classDefs: [],
};

/**
 * Style a node has of its own, without what its class gives it
 *
 * A node's style holds its class's style too, so a change to the class would look like a change
 * to every node that uses it.
 *
 * @param {Object} node Node of a graph model
 * @param {Map<string, Object>} classDefs Classes of the graph model by name
 * @returns {Object|null}
 */
function ownStyle(node, classDefs) {
  if (!node.style) return null;
  const classStyle = classDefs.get(node.className)?.style ?? {};
  const own = Object.fromEntries(
    Object.entries(node.style).filter(
      ([key, value]) => classStyle[key] !== value,
    ),
  );
  return Object.keys(own).length > 0 ? own : null;
}

// Fields of an element, a relation and a boundary of a C4 diagram that are compared as they are.
const NODE_DETAILS = [
  "kindName",
  "technology",
  "description",
  "store",
  "external",
  "named",
  "namedStyle",
];
const EDGE_DETAILS = [
  "kindName",
  "technology",
  "description",
  "macro",
  "named",
  "relationStyle",
];
const SUBGRAPH_DETAILS = [
  "boundary",
  "kindName",
  "technology",
  "description",
  "named",
  "ownStyle",
  "namedStyle",
];

/**
 * Whether any of the fields differs between two versions of an item
 *
 * A field without a value is the same as one that isn't there.
 *
 * @param {Object} a Item before the change
 * @param {Object} b Item after the change
 * @param {string[]} fields Names of the fields
 * @returns {boolean}
 */
function differsIn(a, b, fields) {
  return fields.some(
    (field) =>
      JSON.stringify(a[field] ?? null) !== JSON.stringify(b[field] ?? null),
  );
}

/**
 * What differs between two versions of a node, leaving out what their classes give them
 *
 * A node's color differs when its class or its own style does. A class's label differs when its
 * name or generic type does, and its members when its stereotypes, attributes or methods do. The
 * details of an element of a C4 diagram differ when what it shows besides its label does.
 *
 * @param {Object} a Node before the change
 * @param {Object} b Node after the change
 * @param {Map<string, Object>} baseClasses Classes before the change by name
 * @param {Map<string, Object>} incomingClasses Classes after the change by name
 * @returns {{label: boolean, type: boolean, style: boolean, parent: boolean, members: boolean,
 * attachedTo: boolean, icon: boolean, details: boolean}}
 */
function nodeParts(a, b, baseClasses, incomingClasses) {
  const members = (n) =>
    JSON.stringify([n.annotations ?? [], n.attributes ?? [], n.methods ?? []]);
  return {
    label: a.label !== b.label || (a.generic ?? null) !== (b.generic ?? null),
    type: a.type !== b.type,
    style:
      a.className !== b.className ||
      JSON.stringify(ownStyle(a, baseClasses)) !==
        JSON.stringify(ownStyle(b, incomingClasses)),
    parent: (a.parent ?? null) !== (b.parent ?? null),
    members: members(a) !== members(b),
    attachedTo: (a.attachedTo ?? null) !== (b.attachedTo ?? null),
    icon: (a.icon ?? null) !== (b.icon ?? null),
    details: differsIn(a, b, NODE_DETAILS),
  };
}

/**
 * Class with the lines of its attributes and methods marked as kept, added or removed, so the
 * class box can show what changed in it
 *
 * @param {Object} node Class after the change
 * @param {Object} before Class before the change
 * @returns {Object}
 */
function withMemberDiff(node, before) {
  return {
    ...node,
    memberDiff: {
      attributes: diffItems(before.attributes ?? [], node.attributes ?? []),
      methods: diffItems(before.methods ?? [], node.methods ?? []),
    },
  };
}

/**
 * Whether two versions of a class look different
 *
 * @param {Object} a Class before the change
 * @param {Object} b Class after the change
 * @returns {boolean}
 */
function classChanged(a, b) {
  return JSON.stringify(a.style ?? null) !== JSON.stringify(b.style ?? null);
}

/**
 * Whether two versions of an edge look different
 *
 * @param {Object} a Edge before the change
 * @param {Object} b Edge after the change
 * @returns {boolean}
 */
function edgeChanged(a, b) {
  return (
    a.source !== b.source ||
    a.target !== b.target ||
    a.relation !== b.relation ||
    (a.label ?? null) !== (b.label ?? null) ||
    (a.sourceRelation ?? null) !== (b.sourceRelation ?? null) ||
    (a.sourceMultiplicity ?? null) !== (b.sourceMultiplicity ?? null) ||
    (a.targetMultiplicity ?? null) !== (b.targetMultiplicity ?? null) ||
    differsIn(a, b, EDGE_DETAILS)
  );
}

// Ways an edge can match one between the same nodes in the other version, the best one first.
const EDGE_MATCHES = [
  (a, b) => !edgeChanged(a, b),
  (a, b) => (a.label ?? null) === (b.label ?? null),
  () => true,
];

/**
 * Edges of two versions of a graph by key, where an edge both versions have has the same key in both
 *
 * An edge is known by its source and target. Edges between the same nodes are told apart by what
 * they show: one that stayed the same is matched first, then one that kept its label, and the ones
 * left over are matched in order. So adding or removing one doesn't change the ones after it.
 *
 * @param {Object[]} base Edges before the change
 * @param {Object[]} incoming Edges after the change
 * @returns {{base: Map<string, Object>, incoming: Map<string, Object>}} The edges of each version by
 * key, in their own order
 */
export function edgesByKey(base, incoming, stable = false) {
  if (stable) {
    const byId = (edges) => new Map(edges.map((edge) => [edge.id, edge]));
    return { base: byId(base), incoming: byId(incoming) };
  }
  const pairOf = (edge) => `${edge.source}\u0000${edge.target}`;
  const incomingByPair = Map.groupBy(incoming, pairOf);
  const matches = new Map();
  for (const [pair, edges] of Map.groupBy(base, pairOf)) {
    const candidates = new Set(incomingByPair.get(pair));
    for (const isMatch of EDGE_MATCHES) {
      for (const edge of edges) {
        if (matches.has(edge)) continue;
        const match = [...candidates].find((other) => isMatch(edge, other));
        if (!match) continue;
        matches.set(edge, match);
        candidates.delete(match);
      }
    }
  }
  const keys = new Map(incoming.map((edge, i) => [edge, `incoming:${i}`]));
  return {
    base: new Map(
      base.map((edge, i) => [keys.get(matches.get(edge)) ?? `base:${i}`, edge]),
    ),
    incoming: new Map(incoming.map((edge) => [keys.get(edge), edge])),
  };
}

/**
 * Whether two versions of a subgraph look different
 *
 * @param {Object} a Subgraph before the change
 * @param {Object} b Subgraph after the change
 * @returns {boolean}
 */
function subgraphChanged(a, b) {
  return (
    a.label !== b.label ||
    (a.parent ?? null) !== (b.parent ?? null) ||
    differsIn(a, b, SUBGRAPH_DETAILS)
  );
}

/**
 * Marks the items of the incoming version as added or changed, and adds the removed items of the
 * base version
 *
 * @param {Map<string, Object>} base Items before the change, by key
 * @param {Map<string, Object>} incoming Items after the change, by key
 * @param {(a: Object, b: Object) => boolean} changed Whether two versions of an item look different
 * @param {(item: Object) => Object} asRemoved Removed item as it is shown
 * @param {(item: Object) => string} [idOf] Id of an item, its id field by default
 * @returns {{items: Object[], marks: Map<string, string>, before: Map<string, Object>}} Items to
 * show, the mark of each marked item by id, and the base version of each changed item by id
 */
function mergeItems(
  base,
  incoming,
  changed,
  asRemoved,
  idOf = (item) => item.id,
) {
  const items = [];
  const marks = new Map();
  const changedFrom = new Map();
  for (const [key, item] of incoming) {
    items.push(item);
    const before = base.get(key);
    if (!before) {
      marks.set(idOf(item), "added");
    } else if (changed(before, item)) {
      marks.set(idOf(item), "changed");
      changedFrom.set(idOf(item), before);
    }
  }
  for (const [key, item] of base) {
    if (incoming.has(key)) continue;
    const shown = asRemoved(item);
    items.push(shown);
    marks.set(idOf(shown), "removed");
  }
  return { items, marks, before: changedFrom };
}

/**
 * Differences between two versions of a graph, as one graph that holds both
 *
 * The graph holds every node, edge and subgraph of the incoming version, plus the ones the base
 * version had and the incoming version doesn't. Each one that was added, removed or changed is
 * marked, and each changed one keeps its base version, so the change itself can be shown. Nodes and
 * subgraphs are known by their id, edges by their ends and what they show, and classes by their
 * name. A removed edge gets an id of its own, so it never takes the id of an edge that is still
 * there. A change to a class is a change of the class only, not of the nodes that use it.
 *
 * @param {Object} base Graph model before the change
 * @param {Object} incoming Graph model after the change
 * @returns {{graph: Object, marks: Object, before: Object, parts: Object}} The graph, the mark of
 * each marked node, edge, subgraph and class by id or name, the base version of each changed one,
 * and what differs about each changed node
 */
export function diffGraphs(base, incoming) {
  const byId = (items) => new Map((items ?? []).map((item) => [item.id, item]));
  const byName = (items) =>
    new Map((items ?? []).map((item) => [item.name, item]));
  const baseClasses = byName(base.classDefs);
  const incomingClasses = byName(incoming.classDefs);

  const nodes = mergeItems(
    byId(base.nodes),
    byId(incoming.nodes),
    (a, b) =>
      Object.values(nodeParts(a, b, baseClasses, incomingClasses)).some(
        Boolean,
      ),
    (node) => node,
  );
  const subgraphs = mergeItems(
    byId(base.subgraphs),
    byId(incoming.subgraphs),
    subgraphChanged,
    (subgraph) => subgraph,
  );
  const edgeKeys = edgesByKey(
    base.edges,
    incoming.edges,
    base.can?.stableIds || incoming.can?.stableIds,
  );
  const edges = mergeItems(
    edgeKeys.base,
    edgeKeys.incoming,
    edgeChanged,
    (edge) => ({ ...edge, id: `${REMOVED_EDGE_PREFIX}${edge.id}` }),
  );

  // Removed classes stay in the graph, so removed nodes keep their colors.
  const classDefs = mergeItems(
    baseClasses,
    incomingClasses,
    classChanged,
    (classDef) => classDef,
    (classDef) => classDef.name,
  );

  const partsById = new Map(
    [...nodes.before].map(([id, before]) => [
      id,
      nodeParts(
        before,
        incoming.nodes.find((n) => n.id === id),
        baseClasses,
        incomingClasses,
      ),
    ]),
  );

  return {
    graph: {
      ...layoutFields(incoming),
      ...(incoming.can && { can: incoming.can }),
      ...(incoming.title && { title: incoming.title }),
      ...(incoming.c4Kind && { c4Kind: incoming.c4Kind }),
      nodes: nodes.items.map((node) =>
        partsById.get(node.id)?.members
          ? withMemberDiff(node, nodes.before.get(node.id))
          : node,
      ),
      edges: edges.items,
      subgraphs: subgraphs.items,
      classDefs: classDefs.items,
    },
    marks: {
      nodes: nodes.marks,
      edges: edges.marks,
      subgraphs: subgraphs.marks,
      classDefs: classDefs.marks,
    },
    parts: { nodes: partsById },
    before: {
      nodes: nodes.before,
      edges: edges.before,
      subgraphs: subgraphs.before,
      classDefs: classDefs.before,
    },
  };
}
