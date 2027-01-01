import { Graph, layout } from "@dagrejs/dagre";
import { withRoutesAround } from "./routesAround";
import { contentOf, isSelfContained } from "./subgraphContent";

// How far a relation from a node to itself reaches past the node's right side, top and bottom.
const SELF_LOOP_REACH = 30;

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
 * @param {Object[]} subgraphs Subgraphs of the graph
 * @param {Object[]} nodeBoxes Laid out nodes, anchored at their top-left corner
 * @param {(id: string) => Object} dagreBox Dagre's box for a subgraph, anchored at its center
 * @param {Object[]} [relationBoxes] Boxes of what else should be inside, with the subgraph each is
 * in (if any)
 * @returns {Object[]} Subgraph boxes, anchored at their top-left corner, in the order of subgraphs
 */
function fitSubgraphBoxes(subgraphs, nodeBoxes, dagreBox, relationBoxes = []) {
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
      ...relationBoxes.filter((box) => box.parent === subgraph.id),
    ];
    if (members.length === 0) {
      const { x, y, width, height } = dagreBox(subgraph.id);
      boxes.set(subgraph.id, {
        id: subgraph.id,
        x: x - width / 2,
        y: y - height / 2 - subgraph.title.height,
        width,
        height: height + subgraph.title.height,
      });
      continue;
    }
    const left = Math.min(...members.map((m) => m.x)) - SUBGRAPH_PADDING;
    const top =
      Math.min(...members.map((m) => m.y)) -
      SUBGRAPH_PADDING -
      subgraph.title.height;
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

// How much closer to the edge of a subgraph a relation can come than a node.
const RELATION_INSET = 10;

/**
 * Box a subgraph is drawn around for a route, which is a bit smaller than the route
 *
 * @param {{x: number, y: number}[]} points Points of the route
 * @returns {{x: number, y: number, width: number, height: number}}
 */
function boxAroundRoute(points) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs) + RELATION_INSET;
  const y = Math.min(...ys) + RELATION_INSET;
  return {
    x,
    y,
    width: Math.max(Math.max(...xs) - RELATION_INSET - x, 0),
    height: Math.max(Math.max(...ys) - RELATION_INSET - y, 0),
  };
}

/**
 * Boxes around the relations inside each subgraph, with their labels
 *
 * Without keepsRelationsClear there are none, and a subgraph is drawn around its nodes only.
 *
 * @param {Graph} graph Dagre graph that is laid out
 * @param {Object} graphModel Graph it is of
 * @returns {Object[]} Boxes, each with the innermost subgraph that both ends are in
 */
function relationBoxesOf(graph, graphModel) {
  if (!graphModel.keepsRelationsClear) return [];
  const parentOf = new Map(
    [...graphModel.nodes, ...graphModel.subgraphs].map((item) => [
      item.id,
      item.parent,
    ]),
  );
  const around = (id) => {
    const ids = [];
    for (let at = parentOf.get(id); at; at = parentOf.get(at)) ids.push(at);
    return ids;
  };
  return graph.edges().flatMap(({ v, w, name }) => {
    // Edges without a name only rank what they connect.
    if (!name || !parentOf.has(v) || !parentOf.has(w)) return [];
    const parent = around(v).find((id) => around(w).includes(id));
    if (!parent) return [];
    const { points, x, y, width = 0, height = 0 } = graph.edge(v, w, name);
    const loop = v === w ? selfLoop(graph, graphModel, v, name) : null;
    const inner = (loop?.points ?? points).slice(1, -1);
    const label = loop?.labelPos ?? { x, y };
    const xs = inner.map((p) => p.x);
    const ys = inner.map((p) => p.y);
    if (width > 0) {
      xs.push(label.x - width / 2, label.x + width / 2);
      ys.push(label.y - height / 2, label.y + height / 2);
    }
    if (xs.length === 0) return [];
    const corners = xs.map((cornerX, i) => ({ x: cornerX, y: ys[i] }));
    return [{ parent, ...boxAroundRoute(corners) }];
  });
}

// Room between a subgraph's title and what it would otherwise overlap.
const TITLE_CLEARANCE = 12;

/**
 * First two boxes that overlap, of which one is a subgraph and neither is in the other (if any)
 *
 * @param {Object[]} subgraphBoxes Boxes of the subgraphs, with the subgraph each is in
 * @param {Object[]} nodeBoxes Boxes of the nodes, with the subgraph each is in
 * @returns {[Object, Object]|undefined}
 */
function overlappingBoxes(subgraphBoxes, nodeBoxes) {
  const parentOf = new Map(subgraphBoxes.map((box) => [box.id, box.parent]));
  const isIn = (box, id) => {
    for (let at = box.parent; at; at = parentOf.get(at))
      if (at === id) return true;
    return false;
  };
  const overlap = (a, b) =>
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height;
  for (const [i, subgraph] of subgraphBoxes.entries()) {
    const other = [...subgraphBoxes.slice(i + 1), ...nodeBoxes].find(
      (box) =>
        overlap(subgraph, box) &&
        !isIn(box, subgraph.id) &&
        !isIn(subgraph, box.id),
    );
    if (other) return [subgraph, other];
  }
  return undefined;
}

/**
 * Moves what dagre laid out down where a subgraph's title would overlap something above it
 *
 * Dagre doesn't know about the titles, so the box of a subgraph can reach into what is above it,
 * mostly in a diagram that flows sideways. Everything from the top of the lower one's content down
 * moves by the same distance, so nothing else comes closer together.
 *
 * @param {Graph} graph Dagre graph that is laid out
 * @param {Object} graphModel Graph it is of
 */
function makeRoomForTitles(graph, graphModel) {
  const { subgraphs } = graphModel;
  const topOf = (id) => graph.node(id).y - graph.node(id).height / 2;
  const contentTop = (box) => {
    const tops = [...contentOf(graphModel, box.id)]
      .filter((id) => graph.children(id).length === 0)
      .map(topOf);
    return tops.length > 0 ? Math.min(...tops) : topOf(box.id);
  };

  // A move takes one pair apart for good, so there are never more moves than pairs.
  const pairs = subgraphs.length * (subgraphs.length + graphModel.nodes.length);
  for (let i = 0; i < pairs; i++) {
    const nodeBoxes = graphModel.nodes.map(({ id, parent }) => {
      const { x, y, width, height } = graph.node(id);
      const box = { x: x - width / 2, y: y - height / 2, width, height };
      return { ...box, id, parent };
    });
    const subgraphBoxes = fitSubgraphBoxes(
      subgraphs,
      nodeBoxes,
      (id) => graph.node(id),
      relationBoxesOf(graph, graphModel),
    ).map((box, j) => ({ ...box, parent: subgraphs[j].parent }));
    const pair = overlappingBoxes(subgraphBoxes, nodeBoxes);
    if (!pair) return;

    const [upper, lower] = pair.toSorted(
      (a, b) => contentTop(a) - contentTop(b),
    );
    const from = contentTop(lower);
    const distance = upper.y + upper.height - lower.y + TITLE_CLEARANCE;
    const moves = new Set(
      graph
        .nodes()
        .filter((id) =>
          graph.children(id).length > 0
            ? graph.node(id).y >= from
            : topOf(id) >= from,
        ),
    );
    for (const id of moves) graph.node(id).y += distance;
    for (const { v, w, name } of graph.edges()) {
      const edge = graph.edge(v, w, name);
      const last = edge.points.length - 1;
      edge.points = edge.points.map((point, at) => {
        // The ends of a route stay on their nodes.
        const isMoved =
          at === 0
            ? moves.has(v)
            : at === last
              ? moves.has(w)
              : point.y >= from;
        return isMoved ? { ...point, y: point.y + distance } : point;
      });
      if (edge.y >= from) edge.y += distance;
    }
  }
}

/**
 * Center of a box as dagre lays it out
 *
 * @param {Object} box Box anchored at its center
 * @returns {{x: number, y: number}}
 */
const centerOf = ({ x, y }) => ({ x, y });

// Room between a node and the label of its relation to itself.
const SELF_LABEL_GAP = 8;

/**
 * Route of a relation from a node to itself, and the place of its label
 *
 * Dagre's own route for it goes through the node's side and can cut into the node next to it.
 * This route leaves through the bottom and enters through the top like every other relation,
 * going around the right side. Its points are control points for a basis curve.
 *
 * With keepsRelationsClear the route stays far enough from the node for its label to be next to it.
 * When the graph then flows sideways, the route leaves and enters through the sides and goes around the
 * bottom, where dagre makes room for it.
 *
 * @param {Graph} graph Dagre graph that is laid out
 * @param {Object} graphModel Graph it is of
 * @param {string} id Node
 * @param {string} name Name of the edge in the dagre graph
 * @returns {{points: {x: number, y: number}[], labelPos: {x: number, y: number}}}
 */
function selfLoop(graph, graphModel, id, name) {
  const { x, y, width, height } = graph.node(id);
  const label = graph.edge(id, id, name);
  const reachFor = (size = 0) =>
    graphModel.keepsRelationsClear
      ? Math.max(SELF_LOOP_REACH, size / 2 + SELF_LABEL_GAP)
      : SELF_LOOP_REACH;
  const flow = graphModel.direction;
  if (graphModel.keepsRelationsClear && (flow === "LR" || flow === "RL")) {
    const forward = flow === "LR" ? 1 : -1;
    const front = x + (forward * width) / 2;
    const back = x - (forward * width) / 2;
    const below = y + height / 2 + reachFor(label.height);
    return {
      points: [
        { x: front, y },
        { x: front + forward * SELF_LOOP_REACH, y },
        { x: front + forward * SELF_LOOP_REACH, y: below },
        { x: back - forward * SELF_LOOP_REACH, y: below },
        { x: back - forward * SELF_LOOP_REACH, y },
        { x: back, y },
      ],
      labelPos: { x, y: below },
    };
  }
  const top = y - height / 2;
  const bottom = y + height / 2;
  const outside = x + width / 2 + reachFor(label.width);
  return {
    points: [
      { x, y: bottom },
      { x, y: bottom + SELF_LOOP_REACH },
      { x: outside, y: bottom + SELF_LOOP_REACH },
      { x: outside, y: top - SELF_LOOP_REACH },
      { x, y: top - SELF_LOOP_REACH },
      { x, y: top },
    ],
    labelPos: { x: outside, y },
  };
}

// Room between the labels of edges that share a route.
const LABEL_STACK_GAP = 6;

/**
 * Dagre label of edges that share a route, with room for all their labels stacked
 *
 * @param {Object[]} edges Edges that share the route
 * @returns {Object}
 */
function stackedLabel(edges) {
  const sizes = edges.flatMap((edge) => edge.label ?? []);
  if (sizes.length === 0) return {};
  return {
    width: Math.max(...sizes.map((size) => size.width)),
    height:
      sizes.reduce((sum, size) => sum + size.height, 0) +
      LABEL_STACK_GAP * (sizes.length - 1),
    labelpos: "c",
  };
}

/**
 * Layout engine that lays out a graph with dagre
 */
export const DagreAdapter = {
  name: "dagre",
  label: "Dagre",
  previewsMoves: true,

  /**
   * Lays out a graph
   *
   * Each route starts and ends on the node boxes. A subgraph connected as a whole gets a place in
   * the flow like a node.
   *
   * Dagre only keeps relations away from nodes roughly and puts everything without relations next
   * to each other. A graph can ask for relations that go around what they would otherwise run
   * through, and for rows of nodes and subgraphs without relations.
   *
   * @param {Object} graphModel Graph to lay out, see layOut
   * @returns {Object} Positioned model
   */
  layout(graphModel) {
    const positioned = layoutToFit(graphModel);
    return graphModel.keepsRelationsClear
      ? withRoutesAround(
          graphModel,
          positioned,
          titleBoxes(graphModel.subgraphs, positioned.subgraphs),
        )
      : positioned;
  },
};

// Room of a title from the sides of its subgraph.
const TITLE_INSET = 12;

/**
 * Boxes of the titles of subgraphs
 *
 * @param {Object[]} subgraphs Subgraphs of the graph
 * @param {Object[]} boxes Boxes of the subgraphs, in the same order
 * @returns {Object[]}
 */
function titleBoxes(subgraphs, boxes) {
  return subgraphs.map(({ id, title }, i) => {
    const { x, y, width } = boxes[i];
    return {
      id,
      x: x + TITLE_INSET,
      y: y + TITLE_INSET / 2,
      width: Math.min(title.width, width - 2 * TITLE_INSET),
      height: title.height - TITLE_INSET / 2,
    };
  });
}

/**
 * Subgraphs to lay out separately, the outermost ones only
 *
 * A subgraph can stand in for its content if no edge crosses its boundary. This lets Dagre
 * rank edges to the box itself, and lets the content have its own direction when specified.
 *
 * @param {Object} graphModel Graph
 * @returns {Object[]}
 */
function separateSubgraphs(graphModel) {
  const { subgraphs } = graphModel;
  if (!subgraphs.length) return [];
  const endpoints = new Set(
    graphModel.edges.flatMap((e) => [e.source, e.target]),
  );
  const isolated = subgraphs.filter((subgraph) => {
    if (!subgraph.direction && !endpoints.has(subgraph.id)) return false;
    const inside = contentOf(graphModel, subgraph.id);
    if (!inside.size) return false;
    return isSelfContained(graphModel, inside);
  });
  const ids = new Set(isolated.map((s) => s.id));
  const isInside = (subgraph) => {
    let parent = subgraph.parent;
    while (parent) {
      if (ids.has(parent)) return true;
      parent = subgraphs.find((s) => s.id === parent)?.parent;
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
    subgraphs: positioned.subgraphs.map(move),
    edges: positioned.edges.map((edge) => ({
      ...edge,
      points: edge.points.map(move),
      labelPos: move(edge.labelPos),
    })),
  };
}

/**
 * Boxes of the labels of relations and of the relations of nodes to themselves, so a subgraph is
 * drawn around those in it
 *
 * Without keepsRelationsClear there are none.
 *
 * @param {Object} graphModel Graph
 * @param {Object} positioned Positioned model of what is in the subgraph
 * @returns {Object[]}
 */
function labelBoxes(graphModel, positioned) {
  if (!graphModel.keepsRelationsClear) return [];
  const edges = new Map(graphModel.edges.map((e) => [e.id, e]));
  return positioned.edges.flatMap(({ id, points, labelPos }) => {
    const { source, target, label: size } = edges.get(id);
    const boxes = [];
    if (labelPos && size)
      boxes.push({
        x: labelPos.x - size.width / 2,
        y: labelPos.y - size.height / 2,
        ...size,
      });
    if (source === target) boxes.push(boxAroundRoute(points));
    return boxes;
  });
}

/**
 * Lays out a graph, starting with the subgraphs that can be laid out separately
 *
 * The content of such a subgraph is laid out in its direction, and the subgraph then takes part in
 * the rest of the layout as one box of that size, which its content is moved into.
 *
 * @param {Object} graphModel Graph to lay out
 * @param {boolean} [isStacked] Whether the subgraphs that nothing relates to others go below the
 * rest
 * @returns {Object} Positioned model
 */
function layoutWithSubgraphs(graphModel, isStacked = false) {
  const separate = separateSubgraphs(graphModel);
  if (separate.length === 0) return layoutFlat(graphModel, isStacked);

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
        subgraphs: graphModel.subgraphs
          .filter((s) => inside.has(s.id))
          .map(lift),
        edges: graphModel.edges.filter(
          (e) => inside.has(e.source) && inside.has(e.target),
        ),
      };
      return [subgraph.id, layoutWithSubgraphs(model, isStacked)];
    }),
  );
  const boundsOf = (positioned) => {
    const boxes = [
      ...positioned.nodes,
      ...positioned.subgraphs,
      ...labelBoxes(graphModel, positioned),
    ];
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
  const stands = separate.map((subgraph) => {
    const bounds = boundsOf(inner.get(subgraph.id));
    return {
      id: subgraph.id,
      parent: subgraph.parent,
      width: Math.max(
        bounds.width + 2 * SUBGRAPH_PADDING,
        EMPTY_SUBGRAPH_SIZE.width,
      ),
      height: bounds.height + 2 * SUBGRAPH_PADDING + subgraph.title.height,
    };
  });
  const separateIds = new Set(separate.map((s) => s.id));
  const outer = layoutFlat(
    {
      ...graphModel,
      nodes: [...graphModel.nodes.filter((n) => !hidden.has(n.id)), ...stands],
      subgraphs: graphModel.subgraphs.filter(
        (s) => !hidden.has(s.id) && !separateIds.has(s.id),
      ),
      edges: graphModel.edges.filter(
        (e) => !hidden.has(e.source) && !hidden.has(e.target),
      ),
    },
    isStacked,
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
        y: box.y + subgraph.title.height + SUBGRAPH_PADDING - bounds.y,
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
      ...outer.subgraphs,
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
    subgraphs: graphModel.subgraphs.map((s) => allSubgraphs.get(s.id)),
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
 * Nodes and subgraphs that no relation ties to what is around them
 *
 * @param {Object} graphModel Graph
 * @returns {{id: string, parent: string|null, isSubgraph: boolean}[]}
 */
function looseItems(graphModel) {
  const { nodes, subgraphs, edges } = graphModel;
  const ends = new Set(edges.flatMap((e) => [e.source, e.target]));
  const isLoose = (subgraph) => {
    const inside = contentOf(graphModel, subgraph.id).add(subgraph.id);
    return edges.every((e) => inside.has(e.source) === inside.has(e.target));
  };
  const itemOf =
    (isSubgraph) =>
    ({ id, parent }) => ({ id, parent, isSubgraph });
  return [
    ...nodes.filter((n) => !ends.has(n.id)).map(itemOf(false)),
    ...subgraphs.filter(isLoose).map(itemOf(true)),
  ];
}

/**
 * Puts the nodes and subgraphs that nothing relates to others in rows, when the graph says how long
 * those are
 *
 * Dagre puts them all next to each other, which makes a wide diagram. Edges that only rank put each
 * row below the one before it.
 *
 * @param {Graph} graph Dagre graph
 * @param {Object} graphModel Graph it is of
 * @param {boolean} isStacked Whether the subgraphs also go below what has relations, instead of
 * next to it
 */
function rankInRows(graph, graphModel, isStacked) {
  const loose = looseItems(graphModel);
  const looseIds = new Set(loose.map(({ id }) => id));
  const groups = Map.groupBy(loose, ({ parent, isSubgraph }) =>
    JSON.stringify([parent, isSubgraph]),
  );
  for (const group of groups.values()) {
    const [{ parent, isSubgraph }] = group;
    const inRow = isSubgraph
      ? graphModel.boundariesInRow
      : graphModel.shapesInRow;
    if (!inRow) continue;
    group.slice(inRow).forEach(({ id }, i) => {
      rankSubgraphEdge(graph, group[i].id, id, `row:${id}`);
    });
    if (!isStacked || !isSubgraph) continue;
    const related = [...graphModel.nodes, ...graphModel.subgraphs].filter(
      (item) => item.parent === parent && !looseIds.has(item.id),
    );
    for (const { id } of group.slice(0, inRow))
      for (const above of related)
        rankSubgraphEdge(graph, above.id, id, `stack:${above.id}:${id}`);
  }
}

// Width and height a graph fits best in, how much longer than wide or wider than long it gets
// before another layout is tried, and how much larger that one has to be drawn to be used.
const VIEW = { width: 4, height: 3 };
const TOO_LONG = 2;
const CLEARLY_LARGER = 1.1;

/**
 * Layout of a graph, with the subgraphs nothing relates to others below the rest when those go in
 * rows and that makes a very wide or very tall graph fit the view better
 *
 * @param {Object} graphModel Graph to lay out
 * @returns {Object} Positioned model
 */
function layoutToFit(graphModel) {
  const sizeOf = ({ nodes, subgraphs }) => {
    const boxes = [...nodes, ...subgraphs];
    const spanOf = (at, size) =>
      Math.max(...boxes.map((b) => b[at] + b[size])) -
      Math.min(...boxes.map((b) => b[at]));
    return { width: spanOf("x", "width"), height: spanOf("y", "height") };
  };
  const scaleOf = ({ width, height }) =>
    Math.min(VIEW.width / width, VIEW.height / height);

  const positioned = layoutWithSubgraphs(graphModel);
  if (
    !graphModel.boundariesInRow ||
    !looseItems(graphModel).some((item) => item.isSubgraph)
  )
    return positioned;
  const size = sizeOf(positioned);
  const isTooLong =
    size.width > TOO_LONG * size.height || size.height > TOO_LONG * size.width;
  if (!isTooLong) return positioned;
  const stacked = layoutWithSubgraphs(graphModel, true);
  return scaleOf(sizeOf(stacked)) > CLEARLY_LARGER * scaleOf(size)
    ? stacked
    : positioned;
}

/**
 * Lays out a graph in one direction, with dagre
 *
 * @param {Object} graphModel Graph to lay out
 * @param {boolean} isStacked Whether the subgraphs that nothing relates to others go below the rest
 * @returns {Object} Positioned model
 */
function layoutFlat(graphModel, isStacked) {
  const graph = new Graph({ multigraph: true, compound: true });
  graph.setGraph({
    rankdir: graphModel.direction,
    nodesep: 60,
    ranksep: 80,
  });
  graph.setDefaultEdgeLabel(() => ({}));

  const { subgraphs } = graphModel;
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
  for (const { id, parent, width, height } of graphModel.nodes) {
    graph.setNode(id, { width, height });
    if (parent) graph.setParent(id, parent);
  }
  const touchesSubgraph = (edge) =>
    subgraphIds.has(edge.source) || subgraphIds.has(edge.target);

  // Only the first edge between two nodes in the same direction is handed to dagre, and the
  // others reuse its route. Dagre offsets parallel edges apart, and with an odd number of them
  // one runs through a node's center, which makes dagre throw.
  const keyOf = ({ source, target }) => `${source}\u0000${target}`;
  const representative = new Map();
  const sharing = new Map();
  for (const edge of graphModel.edges) {
    if (touchesSubgraph(edge)) continue;
    const key = keyOf(edge);
    sharing.set(key, [...(sharing.get(key) ?? []), edge]);
    if (!representative.has(key)) representative.set(key, edge);
  }
  // The edge handed to dagre makes room for the labels of every edge that shares its route.
  for (const [key, edge] of representative) {
    const label = stackedLabel(sharing.get(key));
    graph.setEdge(edge.source, edge.target, label, edge.id);
  }

  for (const edge of graphModel.edges) {
    if (touchesSubgraph(edge))
      rankSubgraphEdge(graph, edge.source, edge.target, edge.id);
  }

  rankInRows(graph, graphModel, isStacked);

  layout(graph);
  makeRoomForTitles(graph, graphModel);

  const route = (edge) => {
    if (touchesSubgraph(edge))
      return [
        centerOf(graph.node(edge.source)),
        centerOf(graph.node(edge.target)),
      ];
    const { id } = representative.get(keyOf(edge));
    if (edge.source === edge.target)
      return selfLoop(graph, graphModel, edge.source, id).points;
    return graph.edge(edge.source, edge.target, id).points;
  };

  // The labels of edges that share a route are stacked where dagre put the room for them. An
  // edge without a label that shares a route gets no label position, so where its label would go
  // doesn't land on another label.
  const labelPos = (edge) => {
    if (touchesSubgraph(edge)) return null;
    const key = keyOf(edge);
    const repEdge = representative.get(key);
    // A self-loop's label (or where one would go) sits on its outer side.
    if (edge.source === edge.target) {
      if (repEdge !== edge) return null;
      return selfLoop(graph, graphModel, edge.source, edge.id).labelPos;
    }
    if (!edge.label) return null;
    const { x, y } = graph.edge(edge.source, edge.target, repEdge.id);
    const labeled = sharing.get(key).filter((e) => e.label);
    const heights = labeled.map((e) => e.label.height);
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
      relationBoxesOf(graph, graphModel),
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
