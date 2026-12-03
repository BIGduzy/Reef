import { MINDMAP_NODE_TYPES } from "../../domain/mindmap";

/**
 * Points of a regular hexagon with a flat top that fills a box
 *
 * @param {number} width Width of the box
 * @param {number} height Height of the box
 * @param {number} inset Room left along the edges of the box
 * @returns {string}
 */
function hexagonPoints(width, height, inset) {
  const cut = Math.min(height / 2, width / 4);
  return [
    [cut, inset],
    [width - cut, inset],
    [width - inset, height / 2],
    [width - cut, height - inset],
    [cut, height - inset],
    [inset, height / 2],
  ]
    .map((p) => p.join(","))
    .join(" ");
}

/**
 * Points of a bang, a burst with its spikes around the edge of a box
 *
 * @param {number} width Width of the box
 * @param {number} height Height of the box
 * @param {number} inset Room left along the edges of the box
 * @returns {string}
 */
function bangPoints(width, height, inset) {
  const spikes = 12;
  const cx = width / 2;
  const cy = height / 2;
  const points = [];
  for (let i = 0; i < spikes * 2; i++) {
    const angle = (Math.PI * i) / spikes;
    const reach = i % 2 === 0 ? 1 : 0.78;
    points.push([
      cx + Math.cos(angle) * (cx - inset) * reach,
      cy + Math.sin(angle) * (cy - inset) * reach,
    ]);
  }
  return points.map((p) => p.join(",")).join(" ");
}

/**
 * Path of a cloud, puffs around the edge of a box
 *
 * @param {number} width Width of the box
 * @param {number} height Height of the box
 * @param {number} inset Room left along the edges of the box
 * @returns {string}
 */
function cloudPath(width, height, inset) {
  const w = width - 2 * inset;
  const h = height - 2 * inset;
  const x = (f) => inset + f * w;
  const y = (f) => inset + f * h;
  return [
    `M${x(0.2)},${y(0.85)}`,
    `C${x(0)},${y(0.85)} ${x(0)},${y(0.45)} ${x(0.15)},${y(0.45)}`,
    `C${x(0.12)},${y(0.1)} ${x(0.42)},${y(0)} ${x(0.5)},${y(0.2)}`,
    `C${x(0.6)},${y(0)} ${x(0.88)},${y(0.05)} ${x(0.85)},${y(0.38)}`,
    `C${x(1)},${y(0.4)} ${x(1)},${y(0.85)} ${x(0.8)},${y(0.85)}`,
    "Z",
  ].join(" ");
}

/**
 * Outline of a mindmap shape drawn with SVG, for the shapes a CSS border can't draw
 *
 * Draws a cloud, a bang or a hexagon to fill its box, and every other shape as a box with the
 * corners of its shape, so the inspector can show each one.
 *
 * @param {Object} props
 * @param {string} props.type Node type of the node
 * @param {number} props.width Width of the box
 * @param {number} props.height Height of the box
 * @param {string} [props.className] Class name of the outline
 * @returns {JSX.Element}
 */
export function MindmapShapeOutline({ type, width, height, className }) {
  const inset = 1.5;
  const common = { className };
  switch (type) {
    case MINDMAP_NODE_TYPES.Cloud:
      return <path {...common} d={cloudPath(width, height, inset)} />;
    case MINDMAP_NODE_TYPES.Bang:
      return <polygon {...common} points={bangPoints(width, height, inset)} />;
    case MINDMAP_NODE_TYPES.Hexagon:
      return (
        <polygon {...common} points={hexagonPoints(width, height, inset)} />
      );
    case MINDMAP_NODE_TYPES.Plain:
      return (
        <line
          {...common}
          x1={inset}
          y1={height - inset}
          x2={width - inset}
          y2={height - inset}
        />
      );
    default: {
      const radius = {
        [MINDMAP_NODE_TYPES.Square]: 1,
        [MINDMAP_NODE_TYPES.Rounded]: Math.min(8, height / 3),
        [MINDMAP_NODE_TYPES.Circle]: Math.min(width, height) / 2,
      }[type];
      return (
        <rect
          {...common}
          x={inset}
          y={inset}
          width={width - 2 * inset}
          height={height - 2 * inset}
          rx={radius}
        />
      );
    }
  }
}

// Shapes a CSS border can't draw, which get an SVG outline behind their label.
export const SVG_SHAPES = new Set([
  MINDMAP_NODE_TYPES.Cloud,
  MINDMAP_NODE_TYPES.Bang,
  MINDMAP_NODE_TYPES.Hexagon,
]);
