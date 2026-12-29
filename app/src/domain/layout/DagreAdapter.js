import { Graph, layout } from "@dagrejs/dagre";

// Dagre's rank direction for each direction a diagram can flow in. A diagram without one flows
// top down.
const RANK_DIRECTIONS = { TB: "TB", TD: "TB", BT: "BT", LR: "LR", RL: "RL" };

// How far a relation from a node to itself reaches past the node's right side, top and bottom.
const SELF_LOOP_REACH = 30;

// Room at the top of a subgraph for its title. Dagre doesn't reserve any.
const SUBGRAPH_TITLE_HEIGHT = 28;

// Size of a subgraph without nodes or subgraphs in it.
const EMPTY_SUBGRAPH_SIZE = { width: 160, height: 56 };

// Room between a subgraph's box and the nodes and subgraphs in it.
const SUBGRAPH_PADDING = 20;

/**
 * Boxes around subgraphs, fitted to what is in them
 *
 * Dagre's own box for a subgraph also spans the room its relations pass through, so each box is
 * fitted to the nodes and nested subgraphs in it instead, with room for the title. Nested
 * subgraphs are fitted first.
 *
 * @param {Object[]} subgraphs Subgraphs of the graph model
 * @param {Object[]} nodeBoxes Laid out nodes, anchored at their top-left corner
 * @param {(id: string) => Object} dagreBox Dagre's box for a subgraph, anchored at its center
 * @returns {Object[]} Subgraph boxes, anchored at their top-left corner, in the order of subgraphs
 */
function fitSubgraphBoxes(subgraphs, nodeBoxes, dagreBox) {
  const boxes = new Map();
  const depth = (subgraph) => {
    const parent = subgraphs.find((s) => s.id === subgraph.parent);
    return parent ? 1 + depth(parent) : 0;
  };
  const deepestFirst = [...subgraphs].sort((a, b) => depth(b) - depth(a));
  for (const subgraph of deepestFirst) {
    const members = [
      ...nodeBoxes.filter((box) => box.parent === subgraph.id),
      ...subgraphs
        .filter((s) => s.parent === subgraph.id)
        .map((s) => boxes.get(s.id)),
    ];
    if (members.length === 0) {
      const { x, y, width, height } = dagreBox(subgraph.id);
      boxes.set(subgraph.id, {
        id: subgraph.id,
        x: x - width / 2,
        y: y - height / 2 - SUBGRAPH_TITLE_HEIGHT,
        width,
        height: height + SUBGRAPH_TITLE_HEIGHT,
      });
      continue;
    }
    const left = Math.min(...members.map((m) => m.x)) - SUBGRAPH_PADDING;
    const top =
      Math.min(...members.map((m) => m.y)) -
      SUBGRAPH_PADDING -
      SUBGRAPH_TITLE_HEIGHT;
    const right =
      Math.max(...members.map((m) => m.x + m.width)) + SUBGRAPH_PADDING;
    const bottom =
      Math.max(...members.map((m) => m.y + m.height)) + SUBGRAPH_PADDING;
    boxes.set(subgraph.id, {
      id: subgraph.id,
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
    });
  }
  return subgraphs.map((subgraph) => boxes.get(subgraph.id));
}

/**
 * Center of a box as dagre lays it out
 *
 * @param {Object} box Box anchored at its center
 * @returns {{x: number, y: number}}
 */
const centerOf = ({ x, y }) => ({ x, y });

/**
 * Route of a relation from a node to itself
 *
 * Dagre's own route for it goes through the node's side and can cut into the node next to it.
 * This route leaves through the bottom and enters through the top like every other relation,
 * going around the right side. Its points are control points for a basis curve.
 *
 * @param {Object} node Node as dagre lays it out, anchored at its center
 * @returns {Array<{x: number, y: number}>}
 */
function selfLoopPoints({ x, y, width, height }) {
  const top = y - height / 2;
  const bottom = y + height / 2;
  const outside = x + width / 2 + SELF_LOOP_REACH;
  return [
    { x, y: bottom },
    { x, y: bottom + SELF_LOOP_REACH },
    { x: outside, y: bottom + SELF_LOOP_REACH },
    { x: outside, y: top - SELF_LOOP_REACH },
    { x, y: top - SELF_LOOP_REACH },
    { x, y: top },
  ];
}

// Room between the labels of edges that share a route.
const LABEL_STACK_GAP = 6;

/**
 * Dagre label of edges that share a route, with room for all their labels stacked
 *
 * @param {Object[]} edges Edges that share the route
 * @param {Map<string, Object>} labelSizes Size of each relation label by edge id
 * @returns {Object}
 */
function stackedLabel(edges, labelSizes) {
  const sizes = edges
    .filter((edge) => edge.label)
    .map((edge) => labelSizes.get(edge.id) ?? { width: 0, height: 0 });
  if (sizes.length === 0) return {};
  return {
    label: edges.find((edge) => edge.label).label,
    width: Math.max(...sizes.map((size) => size.width)),
    height:
      sizes.reduce((sum, size) => sum + size.height, 0) +
      LABEL_STACK_GAP * (sizes.length - 1),
    labelpos: "c",
  };
}

/**
 * Layout engine that lays out a graph model top-down with dagre
 */
export const DagreAdapter = {
  /**
   * Lays out a graph model
   *
   * Nodes and subgraphs are anchored at their top-left corner. Each route starts and ends on the
   * node boxes. A subgraph connected as a whole gets a place in the flow like a node.
   *
   * A subgraph with a direction of its own flows that way when no relation crosses into its
   * content from outside it, as Mermaid does. Relations to the subgraph itself don't count.
   *
   * @param {Object} graphModel Graph model to lay out
   * @param {Object} sizes Sizes to lay out
   * @param {Map<string, Object>} sizes.nodes Size of each node's box, by node id
   * @param {Map<string, Object>} sizes.labels Size of each relation label, by relation id
   * @returns {Object} Positioned model
   */
  layout(graphModel, sizes) {
    return layoutWithSubgraphs(graphModel, sizes);
  },
};

/**
 * Ids of the nodes and subgraphs inside a subgraph, at any depth
 *
 * @param {Object} graphModel Graph model
 * @param {string} id Subgraph
 * @returns {Set<string>}
 */
function contentOf(graphModel, id) {
  const inside = new Set();
  let grew = true;
  while (grew) {
    grew = false;
    for (const item of [...graphModel.nodes, ...(graphModel.subgraphs ?? [])]) {
      const isIn = item.parent === id || inside.has(item.parent);
      if (isIn && !inside.has(item.id)) {
        inside.add(item.id);
        grew = true;
      }
    }
  }
  return inside;
}

/**
 * Subgraphs to lay out separately, the outermost ones only
 *
 * A subgraph can stand in for its content if no edge crosses its boundary. This lets Dagre
 * rank edges to the box itself, and lets the content have its own direction when specified.
 *
 * @param {Object} graphModel Graph model
 * @returns {Object[]}
 */
function separateSubgraphs(graphModel) {
  const subgraphs = graphModel.subgraphs ?? [];
  if (!subgraphs.length) return [];
  const endpoints = new Set(
    graphModel.edges.flatMap((e) => [e.source, e.target]),
  );
  const isolated = subgraphs.filter((subgraph) => {
    if (!subgraph.direction && !endpoints.has(subgraph.id)) return false;
    const inside = contentOf(graphModel, subgraph.id);
    if (!inside.size) return false;
    return graphModel.edges.every(
      (e) => inside.has(e.source) === inside.has(e.target),
    );
  });
  const ids = new Set(isolated.map((s) => s.id));
  const isInside = (subgraph) => {
    let parent = subgraph.parent;
    while (parent) {
      if (ids.has(parent)) return true;
      parent = subgraphs.find((s) => s.id === parent)?.parent ?? null;
    }
    return false;
  };
  return isolated.filter((subgraph) => !isInside(subgraph));
}

/**
 * Positioned model moved by an offset
 *
 * @param {Object} positioned Positioned model
 * @param {{x: number, y: number}} offset Offset to move by
 * @returns {Object}
 */
function moved(positioned, { x, y }) {
  const move = (point) => point && { ...point, x: point.x + x, y: point.y + y };
  return {
    nodes: positioned.nodes.map(move),
    subgraphs: (positioned.subgraphs ?? []).map(move),
    edges: positioned.edges.map((edge) => ({
      ...edge,
      points: edge.points.map(move),
      labelPos: move(edge.labelPos),
    })),
  };
}

/**
 * Lays out a graph model, starting with the subgraphs that can be laid out separately
 *
 * The content of such a subgraph is laid out in its direction, and the subgraph then takes part in
 * the rest of the layout as one box of that size, which its content is moved into.
 *
 * @param {Object} graphModel Graph model to lay out
 * @param {Object} sizes Sizes to lay out
 * @returns {Object} Positioned model
 */
function layoutWithSubgraphs(graphModel, sizes) {
  const separate = separateSubgraphs(graphModel);
  if (separate.length === 0) return layoutFlat(graphModel, sizes);

  const insides = new Map(
    separate.map((s) => [s.id, contentOf(graphModel, s.id)]),
  );
  const hidden = new Set(
    [...insides.values()].flatMap((inside) => [...inside]),
  );
  const inner = new Map(
    separate.map((subgraph) => {
      const inside = insides.get(subgraph.id);
      const lift = (item) =>
        item.parent === subgraph.id ? { ...item, parent: null } : item;
      const model = {
        ...graphModel,
        direction: subgraph.direction ?? graphModel.direction,
        nodes: graphModel.nodes.filter((n) => inside.has(n.id)).map(lift),
        subgraphs: (graphModel.subgraphs ?? [])
          .filter((s) => inside.has(s.id))
          .map(lift),
        edges: graphModel.edges.filter(
          (e) => inside.has(e.source) && inside.has(e.target),
        ),
      };
      return [subgraph.id, layoutWithSubgraphs(model, sizes)];
    }),
  );
  const boundsOf = (positioned) => {
    const boxes = [...positioned.nodes, ...(positioned.subgraphs ?? [])];
    if (boxes.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
    const left = Math.min(...boxes.map((b) => b.x));
    const top = Math.min(...boxes.map((b) => b.y));
    return {
      x: left,
      y: top,
      width: Math.max(...boxes.map((b) => b.x + b.width)) - left,
      height: Math.max(...boxes.map((b) => b.y + b.height)) - top,
    };
  };

  // Each such subgraph is one node of its size in the rest of the layout.
  const nodeSizes = new Map(sizes.nodes);
  const stands = separate.map((subgraph) => {
    const bounds = boundsOf(inner.get(subgraph.id));
    nodeSizes.set(subgraph.id, {
      width: Math.max(
        bounds.width + 2 * SUBGRAPH_PADDING,
        EMPTY_SUBGRAPH_SIZE.width,
      ),
      height: bounds.height + 2 * SUBGRAPH_PADDING + SUBGRAPH_TITLE_HEIGHT,
    });
    return { id: subgraph.id, parent: subgraph.parent ?? null };
  });
  const separateIds = new Set(separate.map((s) => s.id));
  const outer = layoutFlat(
    {
      ...graphModel,
      nodes: [...graphModel.nodes.filter((n) => !hidden.has(n.id)), ...stands],
      subgraphs: (graphModel.subgraphs ?? []).filter(
        (s) => !hidden.has(s.id) && !separateIds.has(s.id),
      ),
      edges: graphModel.edges.filter(
        (e) => !hidden.has(e.source) && !hidden.has(e.target),
      ),
    },
    { ...sizes, nodes: nodeSizes },
  );

  // The content goes into the box its subgraph got, below the title.
  const placed = separate.map((subgraph) => {
    const box = outer.nodes.find((n) => n.id === subgraph.id);
    const positioned = inner.get(subgraph.id);
    const bounds = boundsOf(positioned);
    return {
      box: { ...box, id: subgraph.id },
      content: moved(positioned, {
        x: box.x + (box.width - bounds.width) / 2 - bounds.x,
        y: box.y + SUBGRAPH_TITLE_HEIGHT + SUBGRAPH_PADDING - bounds.y,
      }),
    };
  });
  const allNodes = new Map(
    [
      ...outer.nodes.filter((n) => !separateIds.has(n.id)),
      ...placed.flatMap((p) => p.content.nodes),
    ].map((n) => [n.id, n]),
  );
  const allSubgraphs = new Map(
    [
      ...(outer.subgraphs ?? []),
      ...placed.map((p) => p.box),
      ...placed.flatMap((p) => p.content.subgraphs),
    ].map((s) => [s.id, s]),
  );
  const allEdges = new Map(
    [...outer.edges, ...placed.flatMap((p) => p.content.edges)].map((e) => [
      e.id,
      e,
    ]),
  );
  return {
    ...outer,
    nodes: graphModel.nodes.map((n) => allNodes.get(n.id)),
    subgraphs: (graphModel.subgraphs ?? []).map((s) => allSubgraphs.get(s.id)),
    edges: graphModel.edges.map((e) => allEdges.get(e.id)),
  };
}

/**
 * Orders a subgraph's members when some also have edges crossing the boundary
 *
 * Dagre can't connect to a compound node. Give it edges to the leaves for ranking only.
 * The visible edge still runs straight to the box.
 *
 * @param {Graph} graph Dagre graph
 * @param {string} source First endpoint
 * @param {string} target Second endpoint
 * @param {string} id Edge id
 */
function rankSubgraphEdge(graph, source, target, id) {
  const leaves = (node) => {
    const children = graph.children(node);
    return children.length ? children.flatMap(leaves) : [node];
  };
  const from = new Set(leaves(source));
  const to = leaves(target);
  // A group and one of its own members can't be ranked apart.
  if (to.some((node) => from.has(node))) return;

  if (from.size > 1 && to.length > 1) {
    // One junction avoids an edge for every pair of members of two groups.
    const junction = `\u0000${id}`;
    graph.setNode(junction, { width: 1, height: 1 });
    for (const node of from) graph.setEdge(node, junction);
    for (const node of to) graph.setEdge(junction, node);
    return;
  }
  for (const v of from) {
    const successors = new Set(graph.successors(v));
    for (const w of to) {
      if (!successors.has(w)) graph.setEdge(v, w);
    }
  }
}

/**
 * Lays out a graph model in one direction, with dagre
 *
 * @param {Object} graphModel Graph model to lay out
 * @param {Object} sizes Sizes to lay out
 * @returns {Object} Positioned model
 */
function layoutFlat(graphModel, sizes) {
  const graph = new Graph({ multigraph: true, compound: true });
  graph.setGraph({
    rankdir: RANK_DIRECTIONS[graphModel.direction] ?? "TB",
    nodesep: 60,
    ranksep: 80,
  });
  graph.setDefaultEdgeLabel(() => ({}));

  const subgraphs = graphModel.subgraphs ?? [];
  const subgraphIds = new Set(subgraphs.map((subgraph) => subgraph.id));
  const hasContent = new Set(
    [...graphModel.nodes, ...subgraphs].map((item) => item.parent),
  );
  for (const subgraph of subgraphs) {
    graph.setNode(
      subgraph.id,
      hasContent.has(subgraph.id) ? {} : { ...EMPTY_SUBGRAPH_SIZE },
    );
  }
  for (const subgraph of subgraphs) {
    if (subgraph.parent) graph.setParent(subgraph.id, subgraph.parent);
  }
  for (const node of graphModel.nodes) {
    graph.setNode(node.id, { ...sizes.nodes.get(node.id) });
    if (node.parent) graph.setParent(node.id, node.parent);
  }
  const touchesSubgraph = (edge) =>
    subgraphIds.has(edge.source) || subgraphIds.has(edge.target);
  // An edge ranks from the end its text writes first, so a relation written with its target first
  // ranks upwards and its target is drawn before its source.
  const isUpward = (edge) => edge.markerFirst === true;
  const rankPair = (edge) =>
    isUpward(edge) ? [edge.target, edge.source] : [edge.source, edge.target];

  // Only the first edge between two nodes in the same direction is handed to dagre, and the
  // others reuse its route. Dagre offsets parallel edges apart, and with an odd number of them
  // one runs through a node's center, which makes dagre throw.
  const representative = new Map();
  const sharing = new Map();
  for (const edge of graphModel.edges) {
    if (touchesSubgraph(edge)) continue;
    const [v, w] = rankPair(edge);
    const key = `${v}\u0000${w}`;
    sharing.set(key, [...(sharing.get(key) ?? []), edge]);
    if (!representative.has(key)) representative.set(key, edge);
  }
  // The edge handed to dagre makes room for the labels of every edge that shares its route.
  for (const [key, edge] of representative) {
    const [v, w] = rankPair(edge);
    graph.setEdge(v, w, stackedLabel(sharing.get(key), sizes.labels), edge.id);
  }

  for (const edge of graphModel.edges) {
    if (touchesSubgraph(edge)) {
      const [v, w] = rankPair(edge);
      rankSubgraphEdge(graph, v, w, edge.id);
    }
  }

  layout(graph);

  // Upward edges were laid out from target to source, so their route is reversed.
  const route = (edge) => {
    if (touchesSubgraph(edge))
      return [
        centerOf(graph.node(edge.source)),
        centerOf(graph.node(edge.target)),
      ];
    if (edge.source === edge.target)
      return selfLoopPoints(graph.node(edge.source));
    const [v, w] = rankPair(edge);
    const repEdge = representative.get(`${v}\u0000${w}`);
    const points = graph.edge(v, w, repEdge.id).points;
    return isUpward(edge) ? points.toReversed() : points;
  };

  // The labels of edges that share a route are stacked where dagre put the room for them. An
  // edge without a label that shares a route gets no label position, so where its label would go
  // doesn't land on another label.
  const labelPos = (edge) => {
    if (touchesSubgraph(edge)) return null;
    const [v, w] = rankPair(edge);
    const key = `${v}\u0000${w}`;
    const repEdge = representative.get(key);
    // A self-loop's label (or where one would go) sits on its outer side.
    if (edge.source === edge.target) {
      if (repEdge !== edge) return null;
      const node = graph.node(edge.source);
      return { x: node.x + node.width / 2 + SELF_LOOP_REACH, y: node.y };
    }
    if (!edge.label) return null;
    const { x, y } = graph.edge(v, w, repEdge.id);
    const labeled = sharing.get(key).filter((e) => e.label);
    const heights = labeled.map((e) => sizes.labels.get(e.id)?.height ?? 0);
    const total =
      heights.reduce((sum, h) => sum + h, 0) +
      LABEL_STACK_GAP * (labeled.length - 1);
    const index = labeled.indexOf(edge);
    const above =
      heights.slice(0, index).reduce((sum, h) => sum + h, 0) +
      LABEL_STACK_GAP * index;
    return { x, y: y - total / 2 + above + heights[index] / 2 };
  };

  // Box of a laid out node, anchored at its top-left corner.
  const nodeBox = (id) => {
    const { x, y, width, height } = graph.node(id);
    return { id, x: x - width / 2, y: y - height / 2, width, height };
  };

  return {
    nodes: graphModel.nodes.map((node) => nodeBox(node.id)),
    subgraphs: fitSubgraphBoxes(
      subgraphs,
      graphModel.nodes.map((node) => ({
        ...nodeBox(node.id),
        parent: node.parent,
      })),
      (id) => graph.node(id),
    ),
    edges: graphModel.edges.map((edge) => ({
      id: edge.id,
      points: route(edge),
      labelPos: labelPos(edge),
    })),
    // Dagre's points are control points, not a finished path, so they're drawn as a basis curve.
    edgeCurve: "basis",
  };
}
