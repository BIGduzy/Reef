import { sampleRoute } from "./routePath";

// Moves a diagram from one drawn layout to the next. Nodes glide to their new box, relations morph
// into their new route and new nodes and relations appear where they land.

/**
 * Duration of a layout transition in milliseconds
 */
export const DURATION_MS = 240;
// Points each route is resampled to while it morphs, enough for a straight polyline through them
// to look like the curve.
const ROUTE_SAMPLES = 32;
/**
 * Nodes and relations entering in a transition where nothing enters
 */
export const NOTHING_ENTERING = { nodes: new Set(), edges: new Set() };

/**
 * Cubic ease-out
 *
 * @param {number} t Progress from 0 to 1
 * @returns {number}
 */
export const easeOutCubic = (t) => 1 - (1 - t) ** 3;

/**
 * Frame of a drawn model, with node boxes, subgraph boxes and routes by id
 *
 * Each route is resampled evenly along its curve, so any two routes pair up point for point.
 *
 * @param {Object} model Drawn model
 * @returns {{nodes: Map<string, Object>, subgraphs: Map<string, Object>, edges: Map<string, Object>}}
 */
function frameOf(model) {
  return {
    nodes: new Map(model.nodes.map((n) => [n.id, n])),
    subgraphs: new Map((model.subgraphs ?? []).map((s) => [s.id, s])),
    edges: new Map(
      model.edges.map((e) => [
        e.id,
        {
          points: sampleRoute(e.points, model.edgeCurve, ROUTE_SAMPLES),
          labelPos: e.labelPos,
        },
      ]),
    ),
  };
}

const mix = (a, b, t) => a + (b - a) * t;
const mixPoint = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });

/**
 * Frame part of the way between two frames
 *
 * Nodes, subgraphs and relations only in `to` are already where they land.
 *
 * @param {Object} from Frame to start from
 * @param {Object} to Frame to end at
 * @param {number} t Progress from 0 to 1
 * @returns {{nodes: Map<string, Object>, subgraphs: Map<string, Object>, edges: Map<string, Object>}}
 */
export function frameBetween(from, to, t) {
  const boxesBetween = (fromBoxes, toBoxes) => {
    const boxes = new Map();
    for (const [id, box] of toBoxes) {
      const start = fromBoxes.get(id);
      boxes.set(
        id,
        start
          ? {
              id,
              x: mix(start.x, box.x, t),
              y: mix(start.y, box.y, t),
              width: mix(start.width, box.width, t),
              height: mix(start.height, box.height, t),
            }
          : box,
      );
    }
    return boxes;
  };
  const nodes = boxesBetween(from.nodes, to.nodes);
  const subgraphs = boxesBetween(
    from.subgraphs ?? new Map(),
    to.subgraphs ?? new Map(),
  );
  const edges = new Map();
  for (const [id, route] of to.edges) {
    const start = from.edges.get(id);
    if (!start) {
      edges.set(id, route);
      continue;
    }
    edges.set(id, {
      points: route.points.map((point, i) =>
        mixPoint(start.points[i], point, t),
      ),
      labelPos:
        start.labelPos && route.labelPos
          ? mixPoint(start.labelPos, route.labelPos, t)
          : route.labelPos,
    });
  }
  return { nodes, subgraphs, edges };
}

// Smallest change in position or size that counts as a move.
const MOVE_THRESHOLD = 0.5;

function hasMoved(from, to) {
  for (const [id, box] of to.nodes) {
    const start = from.nodes.get(id);
    if (!start) continue;
    if (
      ["x", "y", "width", "height"].some(
        (key) => Math.abs(start[key] - box[key]) > MOVE_THRESHOLD,
      )
    )
      return true;
  }
  for (const [id, route] of to.edges) {
    const start = from.edges.get(id);
    if (!start) continue;
    if (
      route.points.some(
        (p, i) =>
          Math.hypot(p.x - start.points[i].x, p.y - start.points[i].y) >
          MOVE_THRESHOLD,
      )
    )
      return true;
  }
  return false;
}

/**
 * Positioned model of a frame
 *
 * Resampled routes already follow the curve, so they're drawn point to point.
 *
 * @param {Object} frame Frame to convert
 * @returns {Object}
 */
export function toModel(frame) {
  return {
    nodes: [...frame.nodes.values()],
    subgraphs: [...(frame.subgraphs?.values() ?? [])],
    edges: [...frame.edges.entries()].map(([id, route]) => ({ id, ...route })),
    edgeCurve: null,
  };
}

/**
 * Starts a transition to a drawn model
 *
 * Nothing moves when no frame is shown yet, with reduced motion, when the drawn model shares no
 * node with the shown frame, or when nothing moved or entered.
 *
 * @param {Object} target Drawn model to move to
 * @param {Object|null} shown Frame that is shown (if any)
 * @param {boolean} reducedMotion Whether the user prefers reduced motion
 * @returns {{target: Object, to: Object, from: Object|null, entering: Object}}
 */
export function startTransition(target, shown, reducedMotion) {
  const to = frameOf(target);
  const still = { target, to, from: null, entering: NOTHING_ENTERING };
  if (!shown || reducedMotion) return still;
  const sharesANode = [...to.nodes.keys()].some((id) => shown.nodes.has(id));
  if (!sharesANode) return still;

  const entering = {
    nodes: new Set([...to.nodes.keys()].filter((id) => !shown.nodes.has(id))),
    edges: new Set([...to.edges.keys()].filter((id) => !shown.edges.has(id))),
  };
  const anyEntering = entering.nodes.size > 0 || entering.edges.size > 0;
  if (!anyEntering && !hasMoved(shown, to)) return still;
  return { target, to, from: shown, entering };
}
