import { curveBasis, curveLinear, line } from "d3-shape";

// How far from a corner of a route with right angles its line starts to bend.
const CORNER_RADIUS = 8;

// How far a corner is rounded with a Bézier curve that looks like a quarter circle.
const CIRCLE_BEND = 0.5523;

/**
 * Curve of straight lines with rounded corners, in the form of a d3-shape curve
 *
 * Every line keeps its direction. A corner next to a short line is rounded less.
 *
 * @param {Object} context Canvas path the curve draws into
 * @returns {Object}
 */
function curveOrthogonal(context) {
  let points = [];
  const bend = (from, corner, to) => {
    const before = Math.hypot(corner.x - from.x, corner.y - from.y);
    const after = Math.hypot(to.x - corner.x, to.y - corner.y);
    const radius = Math.min(CORNER_RADIUS, before / 2, after / 2);
    if (radius === 0) return;
    const start = lerp(corner, from, radius / before);
    const end = lerp(corner, to, radius / after);
    const pullStart = lerp(start, corner, CIRCLE_BEND);
    const pullEnd = lerp(end, corner, CIRCLE_BEND);
    context.lineTo(start.x, start.y);
    context.bezierCurveTo(
      pullStart.x,
      pullStart.y,
      pullEnd.x,
      pullEnd.y,
      end.x,
      end.y,
    );
  };
  return {
    lineStart() {
      points = [];
    },
    point(x, y) {
      points.push({ x: +x, y: +y });
    },
    lineEnd() {
      if (points.length === 0) return;
      context.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length - 1; i++)
        bend(points[i - 1], points[i], points[i + 1]);
      if (points.length > 1) context.lineTo(points.at(-1).x, points.at(-1).y);
    },
  };
}

// Curves by the positioned model's edgeCurve. Routes with an unknown or missing curve are drawn as a
// straight polyline, which can't distort them.
const CURVES = { basis: curveBasis, orthogonal: curveOrthogonal };

function routeLine(curveName) {
  return line()
    .x((p) => p.x)
    .y((p) => p.y)
    .curve(CURVES[curveName] ?? curveLinear);
}

/**
 * SVG path of a relation's route
 *
 * @param {Array<{x: number, y: number}>} points Points of the route
 * @param {string|null} curveName Curve the route is drawn as (if any)
 * @returns {string}
 */
export function routePath(points, curveName) {
  return routeLine(curveName)(points);
}

// Points traced along each Bézier segment.
const STEPS_PER_SEGMENT = 8;

function lerp(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/**
 * Point on a cubic Bézier curve
 */
function cubic(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x:
      u * u * u * p0.x +
      3 * u * u * t * p1.x +
      3 * u * t * t * p2.x +
      t * t * t * p3.x,
    y:
      u * u * u * p0.y +
      3 * u * u * t * p1.y +
      3 * u * t * t * p2.y +
      t * t * t * p3.y,
  };
}

/**
 * Curve drawn for a route, traced as a dense polyline
 *
 * The curve draws into a recorder instead of an SVG path.
 *
 * @param {Array<{x: number, y: number}>} points Points of the route
 * @param {string|null} curveName Curve the route is drawn as (if any)
 * @returns {Array<{x: number, y: number}>}
 */
function traceRoute(points, curveName) {
  const traced = [];
  let cursor = null;
  const recorder = {
    moveTo(x, y) {
      cursor = { x, y };
      traced.push(cursor);
    },
    lineTo(x, y) {
      const end = { x, y };
      traced.push(end);
      cursor = end;
    },
    bezierCurveTo(x1, y1, x2, y2, x, y) {
      const start = cursor;
      const end = { x, y };
      for (let step = 1; step <= STEPS_PER_SEGMENT; step++) {
        traced.push(
          cubic(
            start,
            { x: x1, y: y1 },
            { x: x2, y: y2 },
            end,
            step / STEPS_PER_SEGMENT,
          ),
        );
      }
      cursor = end;
    },
    closePath() {},
  };
  routeLine(curveName).context(recorder)(points);
  return traced;
}

/**
 * Points spread evenly along the curve drawn for a route
 *
 * Two routes sampled this way pair up point for point, so one can be morphed into the other.
 * Drawn as a straight polyline, the samples look like the curve.
 *
 * @param {Array<{x: number, y: number}>} points Points of the route
 * @param {string|null} curveName Curve the route is drawn as (if any)
 * @param {number} count Number of points to sample
 * @returns {Array<{x: number, y: number}>}
 */
export function sampleRoute(points, curveName, count) {
  const traced = traceRoute(points, curveName);
  const lengths = [0];
  for (let i = 1; i < traced.length; i++) {
    lengths.push(
      lengths[i - 1] +
        Math.hypot(
          traced[i].x - traced[i - 1].x,
          traced[i].y - traced[i - 1].y,
        ),
    );
  }
  const total = lengths.at(-1);
  if (total === 0) return Array.from({ length: count }, () => traced[0]);

  const samples = [];
  let segment = 1;
  for (let i = 0; i < count; i++) {
    const distance = (total * i) / (count - 1);
    while (segment < traced.length - 1 && lengths[segment] < distance)
      segment++;
    const span = lengths[segment] - lengths[segment - 1];
    const t = span === 0 ? 0 : (distance - lengths[segment - 1]) / span;
    samples.push(lerp(traced[segment - 1], traced[segment], t));
  }
  return samples;
}
