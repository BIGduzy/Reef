import {
  CLASS_NODE_TYPE,
  INTERFACE_NODE_TYPE,
  NOTE_NODE_TYPE,
} from "../classDiagram";
import {
  boundaryLines,
  C4_NODE_TYPES,
  elementTypeText,
  isC4Element,
  shownC4Text,
} from "../c4";
import {
  isMindmapNode,
  MINDMAP_NODE_TYPES,
  shownLength,
  shownLines,
} from "../mindmap";
import { NODE_TYPES } from "../flowchart/nodeTypes";
import { STATE_NODE_TYPES } from "../stateDiagram";
import { sampleRoute } from "./routePath";
import { wrapped } from "./wrapped";

const MIN_NODE_WIDTH = 160;
const NODE_HEIGHT = 56;
// Rough width of one label character, and the node's horizontal padding and border. Sizes are
// estimated because a layout needs them before anything is drawn.
const CHAR_WIDTH = 8;
const NODE_CHROME = 32;
const FLOWCHART_TEXT_WIDTH = 200;
const WRAP_AT = Math.floor(FLOWCHART_TEXT_WIDTH / CHAR_WIDTH);

// A diamond only fits a label in the rectangle inscribed at its center, about half its width and
// height, so it needs a bigger box than a rectangle. Its height scales with its width so every
// diamond has the same proportions.
const DIAMOND_ASPECT_RATIO = 1.8; // Width divided by height.
const DIAMOND_WIDTH_FACTOR = 1.6;

const LABEL_CHAR_WIDTH = 8;
const LABEL_HEIGHT = 18;
// Height each extra line of a node label adds.
const NODE_LINE_HEIGHT = 20;

// A class box has its header with the stereotypes and name, then the attributes and the methods,
// each part with some padding. Members are drawn in a narrower font than labels.
export const CLASS_BOX = {
  minWidth: 140,
  lineHeight: 20,
  stereotypeHeight: 16,
  partPadding: 8,
  headerPadding: 10,
  sidePadding: 12,
  charWidth: 7.5,
};

// Room around the text of each node type of a mindmap, across and down. An icon adds a line above
// the text.
const MINDMAP_PADDING = {
  [MINDMAP_NODE_TYPES.Plain]: [28, 18],
  [MINDMAP_NODE_TYPES.Square]: [28, 20],
  [MINDMAP_NODE_TYPES.Rounded]: [28, 20],
  [MINDMAP_NODE_TYPES.Circle]: [24, 24],
  [MINDMAP_NODE_TYPES.Cloud]: [56, 40],
  [MINDMAP_NODE_TYPES.Bang]: [64, 48],
  [MINDMAP_NODE_TYPES.Hexagon]: [48, 20],
};
const MINDMAP_ICON_HEIGHT = 18;

/**
 * Size of a node of a mindmap, from its wrapped label and the room its shape needs around it
 *
 * A circle is as wide as it is high.
 *
 * @param {Object} node Node of a mindmap
 * @returns {{width: number, height: number}}
 */
function mindmapSize(node) {
  const lines = shownLines(node.label || " ");
  const [padX, padY] = MINDMAP_PADDING[node.type];
  const width = Math.max(...lines.map(shownLength), 1) * CHAR_WIDTH + padX;
  const height =
    lines.length * NODE_LINE_HEIGHT +
    padY +
    (node.icon ? MINDMAP_ICON_HEIGHT : 0);
  if (node.type !== MINDMAP_NODE_TYPES.Circle) return { width, height };
  const side = Math.max(width, height);
  return { width: side, height: side };
}

// An element of a C4 diagram has its label, its type with its technology, and its description below
// each other. The type and description are drawn in a smaller font. A person has a head above the
// text, a database has the end of its cylinder there, and a queue has its ends on the sides.
export const C4_BOX = {
  minWidth: 180,
  sidePadding: 16,
  verticalPadding: 14,
  labelCharacters: 24,
  labelLineHeight: 20,
  smallCharacters: 32,
  smallCharWidth: 6.6,
  smallLineHeight: 16,
  descriptionGap: 8,
  headHeight: 36,
  capHeight: 14,
  capWidth: 16,
};

// Characters on a line of a C4 relation's label.
const C4_RELATION_WRAP_AT = 32;

// A note has its text, with room for the folded corner.
const NOTE = { minWidth: 120, padding: 24 };

/**
 * Distance a relation keeps from the node it leaves or enters
 *
 * Clears the ring around a selected node, which is a 2px gap and a 3px ring, with a little room
 * to spare.
 */
export const RELATION_GAP = 7;

/**
 * Lines of a label and the length of its longest line
 *
 * @param {string} label Label, with newlines between its lines
 * @returns {{count: number, longest: number}}
 */
function labelLines(label) {
  const lines = label.split("\n");
  return {
    count: lines.length,
    longest: Math.max(...lines.map((line) => line.length)),
  };
}

/**
 * Label shown in a flowchart node, wrapped for both sizing and drawing
 *
 * Editing and serialization use the original.
 *
 * @param {string} label Label of the node
 * @returns {string}
 */
export function flowchartLabel(label) {
  return wrapped(label, WRAP_AT);
}

/**
 * Text shown in an element of a C4 diagram, wrapped for both sizing and drawing
 *
 * @param {Object} node Element of a C4 diagram
 * @returns {{label: string, type: string, description: string|null}}
 */
export function c4ElementText(node) {
  return {
    label: wrapped(shownC4Text(node.label), C4_BOX.labelCharacters),
    type: wrapped(elementTypeText(node), C4_BOX.smallCharacters),
    description: node.description
      ? wrapped(shownC4Text(node.description), C4_BOX.smallCharacters)
      : null,
  };
}

/**
 * Text shown on a relation, wrapped for both sizing and drawing
 *
 * A relation of a C4 diagram shows its step (if any) before its label and its technology (if any)
 * below it. Other relations show their label as it is.
 *
 * @param {Object} edge Edge of a graph model
 * @returns {{label: string|null, technology: string|null}}
 */
export function relationText(edge) {
  const label = edge.label ?? null;
  if (edge.step === undefined) return { label, technology: null };
  const step = edge.step === null ? "" : `${edge.step}: `;
  const text = `${step}${shownC4Text(label ?? "")}`.trim();
  return {
    label: wrapped(text, C4_RELATION_WRAP_AT) || null,
    technology: edge.technology
      ? wrapped(`[${shownC4Text(edge.technology)}]`, C4_RELATION_WRAP_AT)
      : null,
  };
}

/**
 * Size of an element of a C4 diagram, from its wrapped text and the room its shape needs
 *
 * @param {Object} node Element of a C4 diagram
 * @returns {{width: number, height: number}}
 */
function c4Size(node) {
  const text = c4ElementText(node);
  const label = labelLines(text.label);
  const small = [text.type, text.description].filter(Boolean).map(labelLines);
  const longest = Math.max(
    label.longest * CHAR_WIDTH,
    ...small.map((lines) => lines.longest * C4_BOX.smallCharWidth),
  );
  return {
    width:
      Math.max(C4_BOX.minWidth, longest + 2 * C4_BOX.sidePadding) +
      (node.store === "queue" ? 2 * C4_BOX.capWidth : 0),
    height:
      2 * C4_BOX.verticalPadding +
      label.count * C4_BOX.labelLineHeight +
      small.reduce((sum, { count }) => sum + count, 0) *
        C4_BOX.smallLineHeight +
      (text.description ? C4_BOX.descriptionGap : 0) +
      (node.type === C4_NODE_TYPES.Person ? C4_BOX.headHeight : 0) +
      (node.store === "db" ? 2 * C4_BOX.capHeight : 0),
  };
}

/**
 * Size of a class box, from its stereotypes, name and members
 *
 * @param {Object} node Class node
 * @returns {{width: number, height: number}}
 */
function classSize(node) {
  const annotations = node.annotations ?? [];
  // A class in a diff also shows its removed members.
  const shown = (part) =>
    node.memberDiff?.[part].map((line) => line.text) ?? node[part] ?? [];
  const attributes = shown("attributes");
  const methods = shown("methods");
  const name = node.generic ? `${node.label}<${node.generic}>` : node.label;
  const texts = [
    name,
    ...annotations.map((a) => `«${a}»`),
    ...attributes,
    ...methods,
  ];
  const longest = Math.max(...texts.map((t) => t.length));
  const part = (lines) =>
    Math.max(lines.length, 1) * CLASS_BOX.lineHeight + CLASS_BOX.partPadding;
  // A class without members can be drawn as its header only.
  const hidesMembers =
    node.hidesEmptyMembers && attributes.length === 0 && methods.length === 0;
  return {
    width: Math.max(
      CLASS_BOX.minWidth,
      longest * CLASS_BOX.charWidth + 2 * CLASS_BOX.sidePadding,
    ),
    height:
      annotations.length * CLASS_BOX.stereotypeHeight +
      CLASS_BOX.lineHeight +
      2 * CLASS_BOX.headerPadding +
      (hidesMembers ? 0 : part(attributes) + part(methods)),
  };
}

// Sizes of the states of a state diagram drawn as a mark without a label. A fork or a join is a
// bar across the direction the diagram flows in.
const STATE_MARKS = {
  [STATE_NODE_TYPES.Start]: { width: 22, height: 22 },
  [STATE_NODE_TYPES.End]: { width: 24, height: 24 },
  [STATE_NODE_TYPES.Choice]: { width: 32, height: 32 },
};
const BAR = { length: 80, thickness: 10 };
const MIN_STATE_WIDTH = 100;
const STATE_HEIGHT = 44;

/**
 * Direction a node of a state diagram flows in, its nearest composite state's or the diagram's
 *
 * @param {Object} node Node of the diagram
 * @param {Object} graphModel Graph model the node is in
 * @returns {string}
 */
function flowDirection(node, graphModel) {
  const subgraphs = new Map((graphModel.subgraphs ?? []).map((s) => [s.id, s]));
  for (let id = node.parent; id; id = subgraphs.get(id)?.parent)
    if (subgraphs.get(id)?.direction) return subgraphs.get(id).direction;
  return graphModel.direction ?? "TB";
}

/**
 * Size of a node of a state diagram
 *
 * @param {Object} node Node of the diagram
 * @param {Object} graphModel Graph model the node is in
 * @returns {{width: number, height: number}}
 */
function stateSize(node, graphModel) {
  if (STATE_MARKS[node.type]) return STATE_MARKS[node.type];
  if (
    node.type === STATE_NODE_TYPES.Fork ||
    node.type === STATE_NODE_TYPES.Join
  ) {
    const across = ["LR", "RL"].includes(flowDirection(node, graphModel));
    return across
      ? { width: BAR.thickness, height: BAR.length }
      : { width: BAR.length, height: BAR.thickness };
  }
  const lines = labelLines(node.label);
  return {
    width: Math.max(MIN_STATE_WIDTH, lines.longest * CHAR_WIDTH + NODE_CHROME),
    height: STATE_HEIGHT + (lines.count - 1) * NODE_LINE_HEIGHT,
  };
}

function nodeSize(node, graphModel) {
  if (node.type in STATE_NODE_TYPES) return stateSize(node, graphModel);
  if (node.type === CLASS_NODE_TYPE) return classSize(node);
  if (isMindmapNode(node)) return mindmapSize(node);
  if (isC4Element(node)) return c4Size(node);
  // A lollipop interface is only its name, next to the circle at the end of its relation.
  if (node.type === INTERFACE_NODE_TYPE)
    return { width: node.label.length * CHAR_WIDTH + 16, height: 24 };
  if (node.type === NOTE_NODE_TYPE) {
    const lines = labelLines(node.label || " ");
    return {
      width: Math.max(
        NOTE.minWidth,
        lines.longest * CHAR_WIDTH + NOTE.padding * 2,
      ),
      height: lines.count * NODE_LINE_HEIGHT + NOTE.padding,
    };
  }
  const lines = labelLines(flowchartLabel(node.label));
  const width = Math.max(
    MIN_NODE_WIDTH,
    lines.longest * CHAR_WIDTH + NODE_CHROME,
  );
  const height = NODE_HEIGHT + (lines.count - 1) * NODE_LINE_HEIGHT;
  if (node.type === NODE_TYPES.Decision) {
    const diamondWidth = width * DIAMOND_WIDTH_FACTOR;
    return {
      width: diamondWidth,
      height: Math.max(
        diamondWidth / DIAMOND_ASPECT_RATIO,
        height * DIAMOND_WIDTH_FACTOR,
      ),
    };
  }
  return { width, height };
}

function labelSize(label) {
  const lines = labelLines(label);
  return {
    width: lines.longest * LABEL_CHAR_WIDTH,
    height: lines.count * LABEL_HEIGHT,
  };
}

/**
 * Height of the text on a relation, or of the placeholder for it when there is none
 *
 * @param {Object} edge Edge of a graph model
 * @returns {number}
 */
export function relationTextHeight(edge) {
  const { label, technology } = relationText(edge);
  return labelSize([label, technology].filter(Boolean).join("\n")).height;
}

// A subgraph has its title on one line, and the lines of a C4 boundary below it in a smaller font.
const SUBGRAPH_TITLE = {
  height: 28,
  charWidth: 7.5,
  lineHeight: 16,
  lineCharWidth: 6,
};

/**
 * Size of a subgraph's title with the lines below it (if any)
 *
 * @param {Object} subgraph Subgraph of a graph model
 * @returns {{width: number, height: number}}
 */
function titleSize(subgraph) {
  const lines = boundaryLines(subgraph);
  return {
    width: Math.max(
      (subgraph.label ?? "").length * SUBGRAPH_TITLE.charWidth,
      ...lines.map((line) => line.length * SUBGRAPH_TITLE.lineCharWidth),
    ),
    height: SUBGRAPH_TITLE.height + lines.length * SUBGRAPH_TITLE.lineHeight,
  };
}

/**
 * Sizes a layout engine lays out
 *
 * @param {Object} graphModel Graph model to size
 * @returns {{nodes: Map<string, Object>, titles: Map<string, Object>, labels: Map<string, Object>}}
 * Size of each node's box, of each subgraph's title, and of each relation label (if any), by id
 */
export function drawnSizes(graphModel) {
  return {
    nodes: new Map(
      graphModel.nodes.map((node) => [node.id, nodeSize(node, graphModel)]),
    ),
    titles: new Map(
      (graphModel.subgraphs ?? []).map((subgraph) => [
        subgraph.id,
        titleSize(subgraph),
      ]),
    ),
    labels: new Map(
      graphModel.edges
        .map((edge) => {
          const { label, technology } = relationText(edge);
          return [edge.id, [label, technology].filter(Boolean).join("\n")];
        })
        .filter(([, text]) => text)
        .map(([id, text]) => [id, labelSize(text)]),
    ),
  };
}

/**
 * Ratio of an offset from a node's center to the distance to its outline in that direction
 *
 * The outline is the drawn shape grown by RELATION_GAP, so dividing the offset by the ratio gives
 * the point where the outline is crossed. Growing a diamond evenly by the gap grows each
 * half-diagonal by gap × side length / the other half-diagonal. Other shapes use their box.
 *
 * @param {string} type Node type of the node
 * @param {number} halfWidth Half the width of the node's box
 * @param {number} halfHeight Half the height of the node's box
 * @param {number} dx Horizontal offset from the node's center
 * @param {number} dy Vertical offset from the node's center
 * @returns {number}
 */
function outlineReach(type, halfWidth, halfHeight, dx, dy) {
  if (type === NODE_TYPES.Decision) {
    const side = Math.hypot(halfWidth, halfHeight);
    const grownHalfWidth = halfWidth + (RELATION_GAP * side) / halfHeight;
    const grownHalfHeight = halfHeight + (RELATION_GAP * side) / halfWidth;
    return Math.abs(dx) / grownHalfWidth + Math.abs(dy) / grownHalfHeight;
  }
  return Math.max(
    Math.abs(dx) / (halfWidth + RELATION_GAP),
    Math.abs(dy) / (halfHeight + RELATION_GAP),
  );
}

/**
 * Route end moved from a node's box to just outside the shape drawn in it
 *
 * Keeps the direction from the node's center to the route's next point.
 *
 * @param {Object} node Node the route ends at
 * @param {string} node.type Node type of the node
 * @param {Object} node.box Node's box, anchored at its top-left corner
 * @param {{x: number, y: number}} end End of the route
 * @param {{x: number, y: number}} toward Next point of the route
 * @returns {{x: number, y: number}}
 */
function endOutsideOutline({ type, box }, end, toward) {
  const centerX = box.x + box.width / 2;
  const centerY = box.y + box.height / 2;
  const dx = toward.x - centerX;
  const dy = toward.y - centerY;
  const reach = outlineReach(type, box.width / 2, box.height / 2, dx, dy);
  if (reach === 0) return end;
  return { x: centerX + dx / reach, y: centerY + dy / reach };
}

// Halvings of a line to find where it crosses an outline, which is exact to far below a pixel.
const CROSSING_STEPS = 24;

/**
 * Route end moved along its own line to just outside the shape drawn in a node's box
 *
 * The line keeps its direction, so a line with right angles stays straight. An end next to a short
 * line keeps half of that line.
 *
 * @param {Object} node Node the route ends at
 * @param {string} node.type Node type of the node
 * @param {Object} node.box Node's box, anchored at its top-left corner
 * @param {{x: number, y: number}} end End of the route
 * @param {{x: number, y: number}} from Next point of the route, which the line comes from
 * @returns {{x: number, y: number}}
 */
function endAlongLine({ type, box }, end, from) {
  const length = Math.hypot(end.x - from.x, end.y - from.y);
  if (length === 0) return end;
  const along = { x: (end.x - from.x) / length, y: (end.y - from.y) / length };
  const at = (distance) => ({
    x: from.x + along.x * distance,
    y: from.y + along.y * distance,
  });
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const isOutside = (distance) => {
    const point = at(distance);
    const reach = outlineReach(
      type,
      box.width / 2,
      box.height / 2,
      point.x - center.x,
      point.y - center.y,
    );
    return reach > 1;
  };
  // The line is deepest in the shape where it passes the center.
  let inside = (center.x - from.x) * along.x + (center.y - from.y) * along.y;
  if (inside <= 0 || isOutside(inside)) return end;
  let outside = 0;
  if (!isOutside(outside)) return at(length / 2);
  for (let step = 0; step < CROSSING_STEPS; step++) {
    const middle = (outside + inside) / 2;
    if (isOutside(middle)) outside = middle;
    else inside = middle;
  }
  return at(outside);
}

/**
 * Moves a route's ends to just outside the shapes drawn in its nodes' boxes
 *
 * Each end is aimed at the center of its node, or stays on its own line for a route with right
 * angles.
 *
 * @param {Array<{x: number, y: number}>} points Points of the route
 * @param {Object} source Source node
 * @param {string} source.type Node type of the node
 * @param {Object} source.box Node's box, anchored at its top-left corner
 * @param {Object} target Target node, with the same fields as the source node
 * @param {string|null} [curveName] Curve the route is drawn as (if any)
 * @returns {Array<{x: number, y: number}>}
 */
export function routeToOutlines(points, source, target, curveName) {
  if (points.length < 2) return points;
  const moveEnd = curveName === "orthogonal" ? endAlongLine : endOutsideOutline;
  const first = moveEnd(source, points[0], points[1]);
  const last = moveEnd(target, points.at(-1), points.at(-2));
  return [first, ...points.slice(1, -1), last];
}

/**
 * Positioned model as it's drawn
 *
 * Moves every route's ends to just outside the shapes drawn in the node boxes. Every route gets a
 * label position, which is the one the layout engine reserved (if any) or else halfway along the
 * route.
 *
 * @param {Object} graphModel Graph model of the diagram
 * @param {Object} positionedModel Positioned model of the diagram
 * @returns {Object}
 */
export function drawnRoutes(graphModel, positionedModel) {
  const boxById = new Map(positionedModel.nodes.map((n) => [n.id, n]));
  const outlineById = new Map([
    ...graphModel.nodes.map((n) => [
      n.id,
      { type: n.type, box: boxById.get(n.id) },
    ]),
    ...(positionedModel.subgraphs ?? []).map((box) => [
      box.id,
      { type: null, box },
    ]),
  ]);
  const edgeById = new Map(graphModel.edges.map((e) => [e.id, e]));
  return {
    ...positionedModel,
    edges: positionedModel.edges.map((route) => {
      const edge = edgeById.get(route.id);
      const source = edge && outlineById.get(edge.source);
      const target = edge && outlineById.get(edge.target);
      // A route whose relation or nodes the graph doesn't have is drawn as laid out, and so is a
      // straight branch of a mindmap, which runs from the middle of an idea under its box.
      const isUnderBoxes =
        edge?.relation === "branch" && positionedModel.edgeCurve === "linear";
      const points =
        source?.box && target?.box && !isUnderBoxes
          ? routeToOutlines(
              route.points,
              source,
              target,
              positionedModel.edgeCurve,
            )
          : route.points;
      const labelPos =
        route.labelPos ?? sampleRoute(points, positionedModel.edgeCurve, 3)[1];
      return { ...route, points, labelPos };
    }),
  };
}
