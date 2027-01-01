import { Graph, layout } from "@dagrejs/dagre";
import { boundaryLines } from "../c4";
import { withRoutesAround } from "./routesAround";
import { contentOf, isSelfContained } from "./subgraphContent";

// Dagre's rank direction for each direction a diagram can flow in. A diagram without one flows
// top down.
const RANK_DIRECTIONS = { TB: "TB", TD: "TB", BT: "BT", LR: "LR", RL: "RL" };

// How far a relation from a node to itself reaches past the node's right side, top and bottom.
const SELF_LOOP_REACH = 30;

// Room at the top of a subgraph for its title. Dagre doesn't reserve any.
const SUBGRAPH_TITLE_HEIGHT = 28;
// Height of each line below the title of a C4 boundary, such as its type.
const SUBGRAPH_LINE_HEIGHT = 16;

// Size of a subgraph without nodes or subgraphs in it.
const EMPTY_SUBGRAPH_SIZE = { width: 160, height: 56 };

// Room between a subgraph's box and the nodes and subgraphs in it.
const SUBGRAPH_PADDING = 20;

/**
 * Room at the top of a subgraph for its title and the lines below it (if any)
 *
 * @param {Object} subgraph Subgraph of the graph model
 * @returns {number}
 */
function titleHeight(subgraph) {
  return (
    SUBGRAPH_TITLE_HEIGHT +
    boundaryLines(subgraph).length * SUBGRAPH_LINE_HEIGHT
  );
}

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
        y: y - height / 2 - titleHeight(subgraph),
        width,
        height: height + titleHeight(subgraph),
      });
      continue;
    }
    const left = Math.min(...members.map((m) => m.x)) - SUBGRAPH_PADDING;
    const top =
      Math.min(...members.map((m) => m.y)) -
      SUBGRAPH_PADDING -
      titleHeight(subgraph);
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

// How much closer to the edge of a boundary a relation can come than an element.
const RELATION_INSET = 10;

/**
 * Box a boundary is drawn around for a route, which is a bit smaller than the route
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
 * Boxes around the relations inside each boundary of a C4 diagram, with their labels
 *
 * A relation between two elements of a boundary is part of it, so the boundary is drawn around it.
 * A flowchart's subgraphs are drawn around their nodes only.
 *
 * @param {Graph} graph Dagre graph that is laid out
 * @param {Object} graphModel Graph model it is of
 * @returns {Object[]} Boxes, each with the innermost boundary that both ends are in
 */
function relationBoxesOf(graph, graphModel) {
  if (!graphModel.c4Kind) return [];
  const parentOf = new Map(
    [...graphModel.nodes, ...(graphModel.subgraphs ?? [])].map((item) => [
      item.id,
      item.parent ?? null,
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
 * @param {Object} graphModel Graph model it is of
 */
function makeRoomForTitles(graph, graphModel) {
  const subgraphs = graphModel.subgraphs ?? [];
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

// Room between an element of a C4 diagram and the label of its relation to itself.
const SELF_LABEL_GAP = 8;

/**
 * Route of a relation from a node to itself, and the place of its label
 *
 * Dagre's own route for it goes through the node's side and can cut into the node next to it.
 * This route leaves through the bottom and enters through the top like every other relation,
 * going around the right side. Its points are control points for a basis curve.
 *
 * In a C4 diagram the route stays far enough from the element for its label to be next to it. When
 * the diagram flows sideways, the route leaves and enters through the sides and goes around the
 * bottom, where dagre makes room for it.
 *
 * @param {Graph} graph Dagre graph that is laid out
 * @param {Object} graphModel Graph model it is of
 * @param {string} id Node
 * @param {string} name Name of the edge in the dagre graph
 * @returns {{points: {x: number, y: number}[], labelPos: {x: number, y: number}}}
 */
function selfLoop(graph, graphModel, id, name) {
  const { x, y, width, height } = graph.node(id);
  const label = graph.edge(id, id, name);
  const reachFor = (size = 0) =>
    graphModel.c4Kind
      ? Math.max(SELF_LOOP_REACH, size / 2 + SELF_LABEL_GAP)
      : SELF_LOOP_REACH;
  const flow = RANK_DIRECTIONS[graphModel.direction] ?? "TB";
  if (graphModel.c4Kind && (flow === "LR" || flow === "RL")) {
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
 * Whether an edge shows any text, which a relation of a C4 diagram without a label does when it has
 * a technology or a step
 *
 * @param {Object} edge Edge of the graph model
 * @param {Map<string, Object>} labelSizes Size of each relation label by edge id
 * @returns {boolean}
 */
function showsText(edge, labelSizes) {
  return !!edge.label || labelSizes.has(edge.id);
}

/**
 * Dagre label of edges that share a route, with room for all their labels stacked
 *
 * @param {Object[]} edges Edges that share the route
 * @param {Map<string, Object>} labelSizes Size of each relation label by edge id
 * @returns {Object}
 */
function stackedLabel(edges, labelSizes) {
  const labeled = edges.filter((edge) => showsText(edge, labelSizes));
  const sizes = labeled.map(
    (edge) => labelSizes.get(edge.id) ?? { width: 0, height: 0 },
  );
  if (sizes.length === 0) return {};
  return {
    label: labeled[0].label,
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
  name: "dagre",
  label: "Dagre",
  previewsMoves: true,

  /**
   * Lays out a graph model
   *
   * Nodes and subgraphs are anchored at their top-left corner. Each route starts and ends on the
   * node boxes. A subgraph connected as a whole gets a place in the flow like a node.
   *
   * A subgraph with a direction of its own flows that way when no relation crosses into its
   * content from outside it, as Mermaid does. Relations to the subgraph itself don't count.
   *
   * In a C4 diagram, elements and boundaries without relations go in rows, and relations go around
   * what they would otherwise run through.
   *
   * @param {Object} graphModel Graph model to lay out
   * @param {Object} sizes Sizes to lay out
   * @param {Map<string, Object>} sizes.nodes Size of each node's box, by node id
   * @param {Map<string, Object>} sizes.labels Size of each relation label, by relation id
   * @returns {Object} Positioned model
   */
  layout(graphModel, sizes) {
    if (!graphModel.c4Kind) return layoutWithSubgraphs(graphModel, sizes);
    const positioned = layoutToFit(graphModel, sizes);
    return withRoutesAround(graphModel, positioned, {
      titles: titleBoxes(graphModel.subgraphs ?? [], positioned.subgraphs),
      labelSizes: sizes.labels,
    });
  },
};

// Room of a title from the sides of its boundary, and the rough width of one character of the title
// and of the lines below it.
const TITLE_INSET = 12;
const TITLE_CHAR_WIDTH = 7.5;
const LINE_CHAR_WIDTH = 6;

/**
 * Boxes of the titles of boundaries, with the lines below them
 *
 * @param {Object[]} subgraphs Boundaries of the graph model
 * @param {Object[]} boxes Boxes of the boundaries, in the same order
 * @returns {Object[]}
 */
function titleBoxes(subgraphs, boxes) {
  return subgraphs.map((subgraph, i) => {
    const { x, y, width } = boxes[i];
    const widest = Math.max(
      subgraph.label.length * TITLE_CHAR_WIDTH,
      ...boundaryLines(subgraph).map((line) => line.length * LINE_CHAR_WIDTH),
    );
    return {
      id: subgraph.id,
      x: x + TITLE_INSET,
      y: y + TITLE_INSET / 2,
      width: Math.min(widest, width - 2 * TITLE_INSET),
      height: titleHeight(subgraph) - TITLE_INSET / 2,
    };
  });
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
    return isSelfContained(graphModel, inside);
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
 * Boxes of the labels of the relations of a C4 diagram and of the relations of elements to
 * themselves, so a boundary is drawn around those in it
 *
 * @param {Object} graphModel Graph model
 * @param {Object} positioned Positioned model of what is in the boundary
 * @param {Object} sizes Sizes that are laid out
 * @returns {Object[]}
 */
function labelBoxes(graphModel, positioned, sizes) {
  if (!graphModel.c4Kind) return [];
  const loops = new Set(
    graphModel.edges.filter((e) => e.source === e.target).map((e) => e.id),
  );
  return positioned.edges.flatMap(({ id, points, labelPos }) => {
    const size = sizes.labels.get(id);
    const boxes = [];
    if (labelPos && size)
      boxes.push({
        x: labelPos.x - size.width / 2,
        y: labelPos.y - size.height / 2,
        ...size,
      });
    if (loops.has(id)) boxes.push(boxAroundRoute(points));
    return boxes;
  });
}

/**
 * Lays out a graph model, starting with the subgraphs that can be laid out separately
 *
 * The content of such a subgraph is laid out in its direction, and the subgraph then takes part in
 * the rest of the layout as one box of that size, which its content is moved into.
 *
 * @param {Object} graphModel Graph model to lay out
 * @param {Object} sizes Sizes to lay out
 * @param {boolean} isStacked Whether the boundaries of a C4 diagram that nothing relates to others go
 * below the rest
 * @returns {Object} Positioned model
 */
function layoutWithSubgraphs(graphModel, sizes, isStacked = false) {
  const separate = separateSubgraphs(graphModel);
  if (separate.length === 0) return layoutFlat(graphModel, sizes, isStacked);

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
      return [subgraph.id, layoutWithSubgraphs(model, sizes, isStacked)];
    }),
  );
  const boundsOf = (positioned) => {
    const boxes = [
      ...positioned.nodes,
      ...(positioned.subgraphs ?? []),
      ...labelBoxes(graphModel, positioned, sizes),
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
  const nodeSizes = new Map(sizes.nodes);
  const stands = separate.map((subgraph) => {
    const bounds = boundsOf(inner.get(subgraph.id));
    nodeSizes.set(subgraph.id, {
      width: Math.max(
        bounds.width + 2 * SUBGRAPH_PADDING,
        EMPTY_SUBGRAPH_SIZE.width,
      ),
      height: bounds.height + 2 * SUBGRAPH_PADDING + titleHeight(subgraph),
    });
    return {
      id: subgraph.id,
      parent: subgraph.parent ?? null,
      isBoundary: true,
    };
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
        y: box.y + titleHeight(subgraph) + SUBGRAPH_PADDING - bounds.y,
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

// Elements and boundaries next to each other in a row, unless the diagram sets it, as in Mermaid.
const SHAPES_IN_ROW = 4;
const BOUNDARIES_IN_ROW = 2;

/**
 * Elements and boundaries of a C4 diagram that no relation ties to what is around them
 *
 * @param {Object} graphModel Graph model
 * @returns {{id: string, parent: string|null, isBoundary: boolean}[]}
 */
function looseItems(graphModel) {
  const { nodes, subgraphs = [], edges } = graphModel;
  const ends = new Set(edges.flatMap((e) => [e.source, e.target]));
  const isLoose = (subgraph) => {
    const inside = contentOf(graphModel, subgraph.id).add(subgraph.id);
    return edges.every((e) => inside.has(e.source) === inside.has(e.target));
  };
  const itemOf = (isBoundary) => (item) => ({
    id: item.id,
    parent: item.parent ?? null,
    isBoundary,
  });
  return [
    ...nodes.filter((n) => !ends.has(n.id)).map(itemOf(false)),
    ...subgraphs.filter(isLoose).map(itemOf(true)),
  ];
}

/**
 * Puts the elements and boundaries of a C4 diagram that nothing relates to others in rows
 *
 * Dagre puts them all next to each other, which makes a wide diagram. Edges that only rank put each
 * row below the one before it.
 *
 * @param {Graph} graph Dagre graph
 * @param {Object} graphModel Graph model it is of
 * @param {boolean} isStacked Whether the boundaries also go below what has relations, instead of
 * next to it
 */
function rankInRows(graph, graphModel, isStacked) {
  const loose = looseItems(graphModel);
  const looseIds = new Set(loose.map(({ id }) => id));
  const groups = Map.groupBy(loose, ({ parent, isBoundary }) =>
    JSON.stringify([parent, isBoundary]),
  );
  for (const group of groups.values()) {
    const [{ parent, isBoundary }] = group;
    const inRow = isBoundary
      ? (graphModel.boundariesInRow ?? BOUNDARIES_IN_ROW)
      : (graphModel.shapesInRow ?? SHAPES_IN_ROW);
    group.slice(inRow).forEach(({ id }, i) => {
      rankSubgraphEdge(graph, group[i].id, id, `row:${id}`);
    });
    if (!isStacked || !isBoundary) continue;
    const related = [...graphModel.nodes, ...graphModel.subgraphs].filter(
      (item) => (item.parent ?? null) === parent && !looseIds.has(item.id),
    );
    for (const { id } of group.slice(0, inRow))
      for (const above of related)
        rankSubgraphEdge(graph, above.id, id, `stack:${above.id}:${id}`);
  }
}

// Width and height a diagram fits best in, how much longer than wide or wider than long it gets
// before another layout is tried, and how much larger that one has to be drawn to be used.
const VIEW = { width: 4, height: 3 };
const TOO_LONG = 2;
const CLEARLY_LARGER = 1.1;

/**
 * Layout of a C4 diagram, with the boundaries nothing relates to others below the rest when that
 * makes a very wide or very tall diagram fit the view better
 *
 * @param {Object} graphModel Graph model to lay out
 * @param {Object} sizes Sizes to lay out
 * @returns {Object} Positioned model
 */
function layoutToFit(graphModel, sizes) {
  const sizeOf = ({ nodes, subgraphs }) => {
    const boxes = [...nodes, ...subgraphs];
    const spanOf = (at, size) =>
      Math.max(...boxes.map((b) => b[at] + b[size])) -
      Math.min(...boxes.map((b) => b[at]));
    return { width: spanOf("x", "width"), height: spanOf("y", "height") };
  };
  const scaleOf = ({ width, height }) =>
    Math.min(VIEW.width / width, VIEW.height / height);

  const positioned = layoutWithSubgraphs(graphModel, sizes);
  if (!looseItems(graphModel).some((item) => item.isBoundary))
    return positioned;
  const size = sizeOf(positioned);
  const isTooLong =
    size.width > TOO_LONG * size.height || size.height > TOO_LONG * size.width;
  if (!isTooLong) return positioned;
  const stacked = layoutWithSubgraphs(graphModel, sizes, true);
  return scaleOf(sizeOf(stacked)) > CLEARLY_LARGER * scaleOf(size)
    ? stacked
    : positioned;
}

/**
 * Lays out a graph model in one direction, with dagre
 *
 * @param {Object} graphModel Graph model to lay out
 * @param {Object} sizes Sizes to lay out
 * @param {boolean} isStacked Whether the boundaries of a C4 diagram that nothing relates to others go
 * below the rest
 * @returns {Object} Positioned model
 */
function layoutFlat(graphModel, sizes, isStacked) {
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

  if (graphModel.c4Kind) rankInRows(graph, graphModel, isStacked);

  layout(graph);
  makeRoomForTitles(graph, graphModel);

  // Name of the edge a relation from a node to itself is in the dagre graph.
  const nameOf = ({ source }) =>
    representative.get(`${source}\u0000${source}`).id;
  // Upward edges were laid out from target to source, so their route is reversed.
  const route = (edge) => {
    if (touchesSubgraph(edge))
      return [
        centerOf(graph.node(edge.source)),
        centerOf(graph.node(edge.target)),
      ];
    if (edge.source === edge.target)
      return selfLoop(graph, graphModel, edge.source, nameOf(edge)).points;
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
      return selfLoop(graph, graphModel, edge.source, edge.id).labelPos;
    }
    if (!showsText(edge, sizes.labels)) return null;
    const { x, y } = graph.edge(v, w, repEdge.id);
    const labeled = sharing.get(key).filter((e) => showsText(e, sizes.labels));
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
