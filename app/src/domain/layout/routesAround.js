import { routeToOutlines } from "../geometry/drawnGeometry";
import { sampleRoute } from "../geometry/routePath";

// Room a route that goes around a box keeps from it. Each next route that goes around keeps a bit
// more, so two routes past the same box don't fall on each other.
const CLEARANCE = 16;
const CLEARANCE_STEP = 8;
const CLEARANCES = 3;

// Room between a box and a route that still counts as running into it.
const TOUCH = 3;

// Points sampled along a route to see what it runs into.
const SAMPLES = 60;

// How much longer a route may get to have one bend less.
const BEND_COST = 40;

// How far before and after a bend the line starts to curve.
const BEND_RADIUS = 14;

/**
 * Box grown on every side
 *
 * @param {Object} box Box, anchored at its top-left corner
 * @param {number} by How far to grow it
 * @returns {{left: number, right: number, top: number, bottom: number}} Its sides
 */
function sidesOf(box, by) {
  return {
    left: box.x - by,
    right: box.x + box.width + by,
    top: box.y - by,
    bottom: box.y + box.height + by,
  };
}

/**
 * Whether a point is inside a box
 *
 * @param {{x: number, y: number}} point Point
 * @param {Object} sides Sides of the box
 * @returns {boolean}
 */
const isInside = ({ x, y }, { left, right, top, bottom }) =>
  x > left && x < right && y > top && y < bottom;

/**
 * Whether a straight line runs through a box
 *
 * @param {{x: number, y: number}} from Start of the line
 * @param {{x: number, y: number}} to End of the line
 * @param {Object} sides Sides of the box
 * @returns {boolean}
 */
function crosses(from, to, { left, right, top, bottom }) {
  // Part of the line that is between two opposite sides, for both pairs of sides.
  let start = 0;
  let end = 1;
  for (const [at, by, low, high] of [
    [from.x, to.x - from.x, left, right],
    [from.y, to.y - from.y, top, bottom],
  ]) {
    if (by === 0) {
      if (at <= low || at >= high) return false;
      continue;
    }
    const [first, last] = [(low - at) / by, (high - at) / by].sort(
      (a, b) => a - b,
    );
    start = Math.max(start, first);
    end = Math.min(end, last);
  }
  return start < end;
}

/**
 * Distance between two points
 *
 * @param {{x: number, y: number}} a First point
 * @param {{x: number, y: number}} b Second point
 * @returns {number}
 */
const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * Shortest way between two points along the corners of boxes, that runs through none of them
 *
 * @param {{x: number, y: number}[]} starts Points it can start at
 * @param {{x: number, y: number}[]} ends Points it can end at
 * @param {Object[]} boxes Boxes to go around, anchored at their top-left corner
 * @param {number} clearance Room to keep from the boxes
 * @returns {{x: number, y: number}[]|null} Points of the way, or null when there is none
 */
function wayAround(starts, ends, boxes, clearance) {
  // The corners sit just outside the walls, so a line along a box doesn't count as crossing it.
  const walls = boxes.map((box) => sidesOf(box, clearance - 1));
  const corners = boxes.flatMap((box) => {
    const { left, right, top, bottom } = sidesOf(box, clearance);
    return [
      { x: left, y: top },
      { x: right, y: top },
      { x: left, y: bottom },
      { x: right, y: bottom },
    ];
  });
  const isFree = (point) => !walls.some((wall) => isInside(point, wall));
  const open = starts
    .filter(isFree)
    .map((point) => ({ point, cost: 0, from: null }));
  const goals = new Set(ends.filter(isFree));
  const points = [...corners.filter(isFree), ...goals];
  if (open.length === 0 || goals.size === 0) return null;
  const left = (point) =>
    Math.min(...[...goals].map((g) => distance(point, g)));
  const done = new Set();
  const best = new Map();
  while (open.length > 0) {
    let next = 0;
    for (let i = 1; i < open.length; i++)
      if (open[i].estimate < open[next].estimate) next = i;
    const [at] = open.splice(next, 1);
    if (done.has(at.point)) continue;
    done.add(at.point);
    if (goals.has(at.point)) {
      const way = [];
      for (let step = at; step; step = step.from) way.unshift(step.point);
      return way;
    }
    for (const point of points) {
      if (done.has(point)) continue;
      const cost = at.cost + distance(at.point, point) + BEND_COST;
      if (cost >= (best.get(point) ?? Infinity)) continue;
      if (walls.some((wall) => crosses(at.point, point, wall))) continue;
      best.set(point, cost);
      open.push({ point, cost, from: at, estimate: cost + left(point) });
    }
  }
  return null;
}

/**
 * Shortest way between two points that runs through no box
 *
 * Starts with only the boxes that are known to be in the way, and adds those the way it finds runs
 * into, since most boxes of a large diagram are never near it.
 *
 * @param {{x: number, y: number}[]} starts Points it can start at
 * @param {{x: number, y: number}[]} ends Points it can end at
 * @param {Object[]} known Boxes that are in the way
 * @param {Object[]} boxes Every box to go around
 * @param {number} clearance Room to keep from the boxes
 * @returns {{x: number, y: number}[]|null} Points of the way, or null when there is none
 */
function wayPast(starts, ends, known, boxes, clearance) {
  const near = new Set(known);
  for (;;) {
    const way = wayAround(starts, ends, [...near], clearance);
    if (!way) return null;
    const hit = boxes.filter((box) => {
      if (near.has(box)) return false;
      const wall = sidesOf(box, clearance - 1);
      return way.some(
        (point, i) =>
          isInside(point, wall) || (i > 0 && crosses(way[i - 1], point, wall)),
      );
    });
    if (hit.length === 0) return way;
    for (const box of hit) near.add(box);
  }
}

/**
 * Points of a way as control points of a basis curve, which stays close to its bends
 *
 * @param {{x: number, y: number}[]} way Points of the way
 * @returns {{x: number, y: number}[]}
 */
function roundedBends(way) {
  const toward = (from, to) => {
    const length = distance(from, to);
    const part = length === 0 ? 0 : Math.min(BEND_RADIUS / length, 0.5);
    return {
      x: from.x + (to.x - from.x) * part,
      y: from.y + (to.y - from.y) * part,
    };
  };
  return way.flatMap((point, i) =>
    i === 0 || i === way.length - 1
      ? [point]
      : [toward(point, way[i - 1]), point, point, toward(point, way[i + 1])],
  );
}

/**
 * Points in the middle of the sides of a box, a little outside it
 *
 * @param {Object} box Box, anchored at its top-left corner
 * @param {number} by How far outside it
 * @returns {{x: number, y: number}[]}
 */
function middlesOf(box, by) {
  const { left, right, top, bottom } = sidesOf(box, by);
  const x = (left + right) / 2;
  const y = (top + bottom) / 2;
  return [
    { x, y: top },
    { x, y: bottom },
    { x: left, y },
    { x: right, y },
  ];
}

/**
 * Point of a box nearest to a point
 *
 * @param {Object} box Box, anchored at its top-left corner
 * @param {{x: number, y: number}} point Point
 * @returns {{x: number, y: number}}
 */
const nearestIn = (box, { x, y }) => ({
  x: Math.max(box.x, Math.min(x, box.x + box.width)),
  y: Math.max(box.y, Math.min(y, box.y + box.height)),
});

/**
 * Whether two boxes overlap
 *
 * @param {Object} a First box, anchored at its top-left corner
 * @param {Object} b Second box
 * @returns {boolean}
 */
const overlap = (a, b) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

/**
 * Whether the line of a route runs through a box
 *
 * @param {{x: number, y: number}[]} line Points spread along the route
 * @param {Object} box Box, anchored at its top-left corner
 * @returns {boolean}
 */
function runsThrough(line, box) {
  const sides = sidesOf(box, 0);
  return line.some((point, i) => i > 0 && crosses(line[i - 1], point, sides));
}

/**
 * Place on a route for a label where it covers nothing else, as near a point as there is
 *
 * @param {{x: number, y: number}[]} line Points spread along the route
 * @param {{x: number, y: number}} from Point to stay near
 * @param {{width: number, height: number}} size Size of the label
 * @param {((box: Object) => boolean)[]} rules Checks the box of the label has to pass, of which the
 * last ones are left out first when there is no place that passes them all
 * @returns {{x: number, y: number}} Its center, or the point itself when there is no such place
 */
function freeLabelPlace(line, from, size, rules) {
  const places = [from, ...line]
    .map((point) => ({ point, box: labelBox(point, size) }))
    .sort((a, b) => distance(a.point, from) - distance(b.point, from));
  for (let count = rules.length; count > 0; count--) {
    const free = places.find(({ box }) =>
      rules.slice(0, count).every((passes) => passes(box)),
    );
    if (free) return free.point;
  }
  return from;
}

/**
 * Box of a label
 *
 * @param {{x: number, y: number}} center Center of the label
 * @param {{width: number, height: number}} size Size of the label
 * @returns {Object}
 */
const labelBox = ({ x, y }, { width, height }) => ({
  x: x - width / 2,
  y: y - height / 2,
  width,
  height,
});

/**
 * Positioned model with the relations that run through a box led around it
 *
 * A layout engine only keeps relations away from nodes roughly, and a relation to a subgraph is a
 * straight line. A relation goes around the nodes it doesn't end at, and around the titles of
 * subgraphs when it can. A label that covers an element, a title, another label or the line of another
 * relation moves along its own relation to the nearest place where it doesn't.
 *
 * @param {Object} graphModel Graph model that is laid out
 * @param {Object} positioned Positioned model of it, whose routes are basis curves
 * @param {Object} options
 * @param {Object[]} options.titles Boxes of the titles of subgraphs, with the id of the subgraph
 * @param {Map<string, Object>} options.labelSizes Size of each relation label by edge id
 * @returns {Object}
 */
export function withRoutesAround(
  graphModel,
  positioned,
  { titles, labelSizes },
) {
  const nodeTypes = new Map(graphModel.nodes.map((n) => [n.id, n.type]));
  const boxes = new Map(
    [...(positioned.subgraphs ?? []), ...positioned.nodes].map((b) => [
      b.id,
      b,
    ]),
  );
  const parents = new Map(
    [...graphModel.nodes, ...(graphModel.subgraphs ?? [])].map((item) => [
      item.id,
      item.parent ?? null,
    ]),
  );
  const isIn = (id, other) => {
    for (let at = id; at; at = parents.get(at)) if (at === other) return true;
    return false;
  };
  const edges = new Map(graphModel.edges.map((e) => [e.id, e]));
  const emptySize = { width: 0, height: 0 };
  const sizeOf = (id) => labelSizes.get(id) ?? emptySize;

  let around = 0;
  const routed = positioned.edges.map((route) => {
    const { source, target } = edges.get(route.id);
    const [from, to] = [boxes.get(source), boxes.get(target)];
    // A relation of something to itself, or to what it is in, stays where it is.
    if (isIn(source, target) || isIn(target, source)) return { route };
    const line = sampleRoute(
      routeToOutlines(
        route.points,
        { type: nodeTypes.get(source), box: from },
        { type: nodeTypes.get(target), box: to },
      ),
      positioned.edgeCurve,
      SAMPLES,
    );
    // What is inside an end can't be avoided when the route is measured from its middle.
    const isApart = (id) => !isIn(id, source) && !isIn(id, target);
    const nodes = positioned.nodes.filter((n) => isApart(n.id));
    const others = titles.filter((t) => isApart(t.id));
    const isHit = (box) =>
      line.some((point) => isInside(point, sidesOf(box, TOUCH)));
    const hitNodes = nodes.filter(isHit);
    const hitTitles = others.filter(isHit);
    const hitsNode = hitNodes.length > 0;
    if (!hitsNode && hitTitles.length === 0) return { route };

    const clearance = CLEARANCE + (around % CLEARANCES) * CLEARANCE_STEP;
    // Without room to go around at that distance, a smaller one can still do.
    for (const by of new Set([clearance, CLEARANCE, CLEARANCE / 2])) {
      const starts = middlesOf(from, by);
      const ends = middlesOf(to, by);
      const known = [from, to, ...hitNodes];
      const way =
        wayPast(
          starts,
          ends,
          [...known, ...hitTitles],
          [...nodes, ...others],
          by,
        ) ??
        (hitsNode && wayPast(starts, ends, known, nodes, by));
      if (!way) continue;
      around += 1;
      // It leaves and enters straight through the middle of a side.
      const points = roundedBends([
        nearestIn(from, way[0]),
        ...way,
        nearestIn(to, way.at(-1)),
      ]);
      return { route: { ...route, points }, isMoved: true };
    }
    return { route };
  });

  const lines = new Map(
    routed.map(({ route }) => {
      const { source, target } = edges.get(route.id);
      const [from, to] = [boxes.get(source), boxes.get(target)];
      const points = routeToOutlines(
        route.points,
        { type: nodeTypes.get(source), box: from },
        { type: nodeTypes.get(target), box: to },
      );
      return [route.id, sampleRoute(points, positioned.edgeCurve, SAMPLES)];
    }),
  );
  // Relations that go the same way share a route, so their labels are on each other's line.
  const wayOf = (id) =>
    JSON.stringify([edges.get(id).source, edges.get(id).target]);
  const fixed = [...positioned.nodes, ...titles];
  const placed = new Map();
  const rulesFor = (id) => [
    (box) => !fixed.some((other) => overlap(box, other)),
    (box) => ![...placed.values()].some((other) => overlap(box, other)),
    (box) =>
      ![...lines].some(
        ([other, line]) => wayOf(other) !== wayOf(id) && runsThrough(line, box),
      ),
  ];
  // Labels that cover nothing where they are come first, so the ones that move keep clear of them.
  const moving = [];
  for (const { route, isMoved } of routed) {
    const { id, labelPos } = route;
    if (!labelPos && !labelSizes.has(id)) continue;
    const box = labelPos && labelBox(labelPos, sizeOf(id));
    if (!isMoved && box && rulesFor(id).every((passes) => passes(box)))
      placed.set(id, box);
    else moving.push({ route, isMoved });
  }
  const labelPlaces = new Map();
  for (const { route, isMoved } of moving) {
    const { id } = route;
    const line = lines.get(id);
    const from =
      (!isMoved && route.labelPos) || line[Math.floor(line.length / 2)];
    const place = freeLabelPlace(line, from, sizeOf(id), rulesFor(id));
    labelPlaces.set(id, place);
    placed.set(id, labelBox(place, sizeOf(id)));
  }
  return {
    ...positioned,
    edges: routed.map(({ route }) => ({
      ...route,
      labelPos: labelPlaces.get(route.id) ?? route.labelPos,
    })),
  };
}
