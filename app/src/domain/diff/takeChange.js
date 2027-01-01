import { edgesByKey, REMOVED_EDGE_PREFIX } from "./graphDiff";

/**
 * Ids of the nodes and subgraphs of a graph, which an edge can end at
 *
 * @param {Object} graph Graph model
 * @returns {Set<string>}
 */
function endIds(graph) {
  return new Set(
    [...graph.nodes, ...(graph.subgraphs ?? [])].map((item) => item.id),
  );
}

/**
 * Graph with the nodes and subgraphs an edge needs, taken from the incoming graph when they're
 * missing
 *
 * @param {Object} graph Graph the edge is added to
 * @param {Object} incoming Graph the edge comes from
 * @param {Object} edge Edge to add
 * @returns {Object}
 */
function withEnds(graph, incoming, edge) {
  let result = graph;
  for (const end of [edge.source, edge.target]) {
    if (endIds(result).has(end)) continue;
    const node = incoming.nodes.find((n) => n.id === end);
    const subgraph = (incoming.subgraphs ?? []).find((s) => s.id === end);
    if (node) result = withNode(result, incoming, node);
    else if (subgraph) result = withSubgraph(result, incoming, subgraph);
  }
  return result;
}

/**
 * Graph with a node from the incoming graph added or replacing the node with its id
 *
 * The node's subgraph and class come along when the graph doesn't have them yet.
 *
 * @param {Object} graph Graph to add the node to
 * @param {Object} incoming Graph the node comes from
 * @param {Object} node Node to add
 * @returns {Object}
 */
function withNode(graph, incoming, node) {
  let result = graph;
  if (
    node.parent &&
    !(result.subgraphs ?? []).some((s) => s.id === node.parent)
  ) {
    const subgraph = (incoming.subgraphs ?? []).find(
      (s) => s.id === node.parent,
    );
    if (subgraph) result = withSubgraph(result, incoming, subgraph);
  }
  const classDefs = result.classDefs ?? [];
  if (node.className && !classDefs.some((c) => c.name === node.className)) {
    const classDef = (incoming.classDefs ?? []).find(
      (c) => c.name === node.className,
    );
    if (classDef) result = { ...result, classDefs: [...classDefs, classDef] };
  }
  const exists = result.nodes.some((n) => n.id === node.id);
  return {
    ...result,
    nodes: exists
      ? result.nodes.map((n) => (n.id === node.id ? node : n))
      : [...result.nodes, node],
  };
}

/**
 * Graph with a subgraph from the incoming graph added or replacing the subgraph with its id
 *
 * @param {Object} graph Graph to add the subgraph to
 * @param {Object} incoming Graph the subgraph comes from
 * @param {Object} subgraph Subgraph to add
 * @returns {Object}
 */
function withSubgraph(graph, incoming, subgraph) {
  let result = graph;
  const subgraphs = () => result.subgraphs ?? [];
  if (subgraph.parent && !subgraphs().some((s) => s.id === subgraph.parent)) {
    const parent = (incoming.subgraphs ?? []).find(
      (s) => s.id === subgraph.parent,
    );
    if (parent) result = withSubgraph(result, incoming, parent);
  }
  const exists = subgraphs().some((s) => s.id === subgraph.id);
  return {
    ...result,
    subgraphs: exists
      ? subgraphs().map((s) => (s.id === subgraph.id ? subgraph : s))
      : [...subgraphs(), subgraph],
  };
}

/**
 * Graph with an edge from the incoming graph added after its own
 *
 * Ids count the edges between the same nodes, so the graph can have the edge's id for another one.
 * The edge gets an id of its own then.
 *
 * @param {Object} graph Graph to add the edge to
 * @param {Object} edge Edge to add
 * @returns {Object}
 */
function withEdge(graph, edge) {
  const taken = new Set(graph.edges.map((e) => e.id));
  let id = edge.id;
  for (let n = 1; taken.has(id); n++) id = `${edge.id}:${n}`;
  return { ...graph, edges: [...graph.edges, { ...edge, id }] };
}

/**
 * Graph with the incoming edges of a node or subgraph whose other end is in the graph, unless
 * they're there
 *
 * @param {Object} graph Graph the node or subgraph was added to
 * @param {Object} incoming Graph the node or subgraph comes from
 * @param {string} id Id of the node or subgraph
 * @returns {Object}
 */
function withEdgesOf(graph, incoming, id) {
  const ends = endIds(graph);
  const keys = edgesByKey(graph.edges, incoming.edges);
  let result = graph;
  for (const [key, edge] of keys.incoming) {
    const touches = edge.source === id || edge.target === id;
    if (!touches || keys.base.has(key)) continue;
    if (!ends.has(edge.source) || !ends.has(edge.target)) continue;
    result = withEdge(result, edge);
  }
  return result;
}

/**
 * Graph with a class taken from the incoming graph, or without it when the incoming graph has none
 *
 * @param {Object} graph Graph to change
 * @param {Object} incoming Graph the class comes from
 * @param {string} name Name of the class
 * @returns {Object}
 */
function withClassChange(graph, incoming, name) {
  const classDefs = graph.classDefs ?? [];
  const classDef = (incoming.classDefs ?? []).find((c) => c.name === name);
  if (!classDef) {
    return {
      ...graph,
      classDefs: classDefs.filter((c) => c.name !== name),
      nodes: graph.nodes.map((n) =>
        n.className === name ? { ...n, className: null } : n,
      ),
    };
  }
  const exists = classDefs.some((c) => c.name === name);
  return {
    ...graph,
    classDefs: exists
      ? classDefs.map((c) => (c.name === name ? classDef : c))
      : [...classDefs, classDef],
  };
}

/**
 * Whether a change can be accepted or rejected on its own
 *
 * An edge added or removed with one of its ends follows the decision on that node or subgraph.
 *
 * @param {Object} diff Result of diffGraphs
 * @param {{kind: string, id: string}} change Kind (`node`, `edge`, `subgraph` or `classDef`) and id of the change, the name for a class
 * @returns {boolean}
 */
export function isOwnChange(diff, change) {
  const marks = diff.marks[`${change.kind}s`];
  if (!marks.has(change.id)) return false;
  if (change.kind !== "edge") return true;
  const edge = diff.graph.edges.find((e) => e.id === change.id);
  const endMark = (id) =>
    diff.marks.nodes.get(id) ?? diff.marks.subgraphs.get(id);
  return ![edge.source, edge.target].some(
    (id) => endMark(id) === "added" || endMark(id) === "removed",
  );
}

/**
 * Change to take in the opposite direction to reject one item of a review
 *
 * Only relation ids depend on the direction of the diff. A changed relation may have a different
 * id on each side, even when it connects the same nodes.
 *
 * @param {Object} diff Result of diffGraphs
 * @param {{kind: string, id: string}} change Change in the forward diff
 * @returns {{kind: string, id: string}}
 */
export function reverseChange(diff, change) {
  if (change.kind !== "edge") return change;
  const { id } = change;
  switch (diff.marks.edges.get(id)) {
    case "added":
      return { kind: "edge", id: REMOVED_EDGE_PREFIX + id };
    case "removed":
      return { kind: "edge", id: id.slice(REMOVED_EDGE_PREFIX.length) };
    case "changed":
      return { kind: "edge", id: diff.before.edges.get(id).id };
    default:
      return change;
  }
}

/**
 * Current graph with one change from the incoming graph taken over
 *
 * The change is a node, edge or subgraph a diff of the two graphs marks as added, removed or
 * changed, known by its id in that diff. An added or changed item is copied from the incoming
 * graph, with the nodes, subgraph and class it needs. An added node brings its edges to the nodes
 * the graph has, and so does an added subgraph. A removed node goes with its edges, a removed
 * subgraph goes with its edges and leaves its nodes in the subgraph around it, and the nodes of a
 * removed class lose it.
 *
 * @param {Object} current Graph model the change is taken into
 * @param {Object} incoming Graph model the change comes from
 * @param {{kind: string, id: string}} change Kind (`node`, `edge`, `subgraph` or `classDef`) and id of the change, the name for a class
 * @returns {Object} The current graph with the change
 */
export function takeChange(current, incoming, change) {
  if (change.kind === "classDef")
    return withClassChange(current, incoming, change.id);

  if (change.kind === "node") {
    const node = incoming.nodes.find((n) => n.id === change.id);
    if (node) {
      const isNew = !current.nodes.some((n) => n.id === node.id);
      const result = withNode(current, incoming, node);
      return isNew ? withEdgesOf(result, incoming, node.id) : result;
    }
    return {
      ...current,
      nodes: current.nodes.filter((n) => n.id !== change.id),
      edges: current.edges.filter(
        (e) => e.source !== change.id && e.target !== change.id,
      ),
    };
  }

  if (change.kind === "edge") {
    if (change.id.startsWith(REMOVED_EDGE_PREFIX)) {
      const id = change.id.slice(REMOVED_EDGE_PREFIX.length);
      return { ...current, edges: current.edges.filter((e) => e.id !== id) };
    }
    const edge = incoming.edges.find((e) => e.id === change.id);
    if (!edge) return current;
    const keys = edgesByKey(current.edges, incoming.edges);
    const [key] = [...keys.incoming].find(([, e]) => e === edge);
    const existing = keys.base.get(key);
    if (existing) {
      return {
        ...current,
        edges: current.edges.map((e) =>
          e === existing ? { ...edge, id: e.id } : e,
        ),
      };
    }
    return withEdge(withEnds(current, incoming, edge), edge);
  }

  const subgraph = (incoming.subgraphs ?? []).find((s) => s.id === change.id);
  if (subgraph) {
    const isNew = !endIds(current).has(subgraph.id);
    const result = withSubgraph(current, incoming, subgraph);
    return isNew ? withEdgesOf(result, incoming, subgraph.id) : result;
  }
  const removed = (current.subgraphs ?? []).find((s) => s.id === change.id);
  if (!removed) return current;
  return {
    ...current,
    subgraphs: current.subgraphs
      .filter((s) => s.id !== change.id)
      .map((s) =>
        s.parent === change.id ? { ...s, parent: removed.parent } : s,
      ),
    nodes: current.nodes.map((n) =>
      n.parent === change.id ? { ...n, parent: removed.parent } : n,
    ),
    edges: current.edges.filter(
      (e) => e.source !== change.id && e.target !== change.id,
    ),
  };
}
