// How much a step to the side counts against an item off the row or column, compared to a step in
// the asked direction.
const SIDEWAYS_WEIGHT = 2;

/**
 * Center of a box
 *
 * @param {{x: number, y: number, width: number, height: number}} box Box anchored at its top-left
 * @returns {{x: number, y: number}}
 */
export function centerOf(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Whether two boxes overlap on one axis, so they share a row (y) or a column (x)
 *
 * @param {Object} a Box anchored at its top-left
 * @param {Object} b Box anchored at its top-left
 * @param {"x"|"y"} axis Axis to compare on
 * @returns {boolean}
 */
function overlapsOn(a, b, axis) {
  const size = axis === "x" ? "width" : "height";
  return a[axis] <= b[axis] + b[size] && b[axis] <= a[axis] + a[size];
}

/**
 * How near a box lies in a direction from another box (if it lies in that direction at all)
 *
 * A box in the same row, for left and right, or the same column, for up and down, is in line and
 * wins over any box that isn't. Among either, the nearest in that direction wins, and for a box that
 * isn't in line, steps to the side count double.
 *
 * @param {Object} box Box anchored at its top-left, which can have no size
 * @param {Object} from Box to look from
 * @param {"up"|"down"|"left"|"right"} direction Direction to look in
 * @returns {{score: number, isInLine: boolean}|null}
 */
function nearness(box, from, direction) {
  const axis = direction === "up" || direction === "down" ? "y" : "x";
  const side = axis === "y" ? "x" : "y";
  const sign = direction === "up" || direction === "left" ? -1 : 1;
  const origin = centerOf(from);
  const center = centerOf(box);
  const ahead = (center[axis] - origin[axis]) * sign;
  if (ahead <= 0) return null;
  const isInLine = overlapsOn(box, from, side);
  const score = isInLine
    ? ahead
    : ahead + Math.abs(center[side] - origin[side]) * SIDEWAYS_WEIGHT;
  return { score, isInLine };
}

/**
 * Whether one nearness beats another
 *
 * @param {Object} a Nearness of a candidate
 * @param {Object|null} b Nearness of the best so far (if any)
 * @returns {boolean}
 */
function beats(a, b) {
  if (!b) return true;
  if (a.isInLine !== b.isInLine) return a.isInLine;
  return a.score < b.score;
}

/**
 * Nearest box in a direction from another box
 *
 * Only boxes whose center lies in that direction count. A box in the same row, for left and right,
 * or the same column, for up and down, wins over any other, the nearest one first. Without one, the
 * box closest in that direction wins, with steps to the side counting double.
 *
 * @param {Object[]} boxes Boxes with an id, anchored at their top-left
 * @param {{x: number, y: number, width: number, height: number}} from Box to look from, which can
 * have no size, such as a point on a relation
 * @param {"up"|"down"|"left"|"right"} direction Direction to look in
 * @param {string} [skipId] Box to leave out, such as the one looked from (if any)
 * @returns {string|null} Id of the nearest box, or null if there is none in that direction
 */
export function nearestInDirection(boxes, from, direction, skipId) {
  let best = null;
  for (const box of boxes) {
    if (box.id === skipId) continue;
    const near = nearness(box, from, direction);
    if (near && beats(near, best)) best = { ...near, id: box.id };
  }
  return best?.id ?? null;
}

/**
 * Nearest line in a direction from a box, such as a relation
 *
 * Each line counts by its point nearest in that direction, so a line that runs right up to the
 * box wins over one whose middle happens to be close.
 *
 * @param {{id: string, points: {x: number, y: number}[]}[]} lines Lines with an id, as points
 * spread along them
 * @param {Object} from Box to look from, which can have no size
 * @param {"up"|"down"|"left"|"right"} direction Direction to look in
 * @param {string} [skipId] Line to leave out, such as the one looked from (if any)
 * @returns {string|null} Id of the nearest line, or null if there is none in that direction
 */
export function nearestLineInDirection(lines, from, direction, skipId) {
  let best = null;
  for (const line of lines) {
    if (line.id === skipId) continue;
    for (const point of line.points) {
      const near = nearness({ ...point, width: 0, height: 0 }, from, direction);
      if (near && beats(near, best)) best = { ...near, id: line.id };
    }
  }
  return best?.id ?? null;
}

/**
 * Layout in which a node lands nearest to a point
 *
 * @param {{positioned: Object}[]} layouts Layouts to choose from, each with its positional model
 * @param {string} nodeId Node to look at in each layout
 * @param {{x: number, y: number}} point Point to measure from, such as the pointer
 * @returns {number} Index of the nearest layout, or -1 when none holds the node
 */
export function nearestLanding(layouts, nodeId, point) {
  let best = -1;
  let bestDistance = Infinity;
  layouts.forEach((layout, index) => {
    // The node can be a subgraph, which has a box among the subgraphs.
    const box =
      layout.positioned.nodes.find((n) => n.id === nodeId) ??
      layout.positioned.subgraphs?.find((s) => s.id === nodeId);
    if (!box) return;
    const center = centerOf(box);
    const distance = Math.hypot(center.x - point.x, center.y - point.y);
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
}

/**
 * Subgraph a node or a subgraph is in (if any)
 *
 * @param {Object} graph Graph model
 * @param {string} id Node or subgraph
 * @returns {string|null}
 */
function subgraphOf(graph, id) {
  const item =
    graph.nodes.find((n) => n.id === id) ??
    graph.subgraphs?.find((s) => s.id === id);
  return item?.parent ?? null;
}

/**
 * Innermost box that holds a point, such as the subgraph the pointer is in
 *
 * A box inside another is smaller than it, so the smallest box holding the point is the innermost.
 *
 * @param {Object[]} boxes Boxes with an id, anchored at their top-left
 * @param {{x: number, y: number}} point Point to look at
 * @returns {string|null} Id of the innermost box, or null when no box holds the point
 */
export function innermostBoxAt(boxes, point) {
  let best = null;
  for (const box of boxes ?? []) {
    const holds =
      point.x >= box.x &&
      point.x <= box.x + box.width &&
      point.y >= box.y &&
      point.y <= box.y + box.height;
    if (holds && (!best || box.width * box.height < best.width * best.height))
      best = box;
  }
  return best?.id ?? null;
}

/**
 * Layout to drop a node in, among the layouts that put it in the box under the pointer the one in
 * which it lands nearest to the pointer
 *
 * The box is the innermost one under the pointer in the diagram as it was when the drag started,
 * so the boxes don't move under the pointer while it drags. Outside every box, the node goes to
 * the top. Boxes are subgraphs by default, a node is in a subgraph when it is its parent. A diagram
 * type can drop onto other boxes, such as the ideas of a mindmap, with what a node is in. When no
 * layout puts the node in the box under the pointer, or outside every box when there it can't be,
 * there is nothing to drop it in.
 *
 * @param {{graph: Object, positioned: Object}[]} layouts Layouts to choose from
 * @param {string} nodeId Node that is dropped
 * @param {{x: number, y: number}} pointer Pointer, in diagram coordinates
 * @param {{x: number, y: number}} center Center of the dropped node, in diagram coordinates
 * @param {Object[]} boxes Boxes of the diagram as it was when the drag started
 * @param {((graph: Object, id: string) => string|null)|null} [placeOf] Box a node is in, in a graph,
 * its subgraph without one
 * @returns {number} Index of the layout, or -1 when there is none
 */
export function dropLanding(layouts, nodeId, pointer, center, boxes, placeOf) {
  const placeIn = placeOf ?? subgraphOf;
  const parent = innermostBoxAt(boxes, pointer);
  const candidates = layouts
    .map((layout, index) => ({ layout, index }))
    .filter(({ layout }) => placeIn(layout.graph, nodeId) === parent);
  const nearest = nearestLanding(
    candidates.map(({ layout }) => layout),
    nodeId,
    center,
  );
  return nearest === -1 ? -1 : candidates[nearest].index;
}
