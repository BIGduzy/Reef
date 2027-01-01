import { BRANCH, mindmapTree } from "../mindmap";

// Room between a node and its children, and between the branches of one node.
const GAP_X = 56;
const GAP_Y = 14;
// Room around the whole mindmap.
const MARGIN = 20;

/**
 * Lays out the branches of one side of a mindmap, each child beside its parent and the children of
 * a node stacked around its middle
 *
 * @param {Object} tree Tree of the mindmap
 * @param {(id: string) => {width: number, height: number}} sizeOf Size of each node
 * @returns {{height: (id: string) => number, place: Function}}
 */
function branchLayout(tree, sizeOf) {
  const heights = new Map();
  const height = (id) => {
    if (heights.has(id)) return heights.get(id);
    const children = tree.childrenOf(id);
    const stacked =
      children.reduce((sum, child) => sum + height(child), 0) +
      GAP_Y * Math.max(children.length - 1, 0);
    const result = Math.max(sizeOf(id).height, stacked);
    heights.set(id, result);
    return result;
  };
  /**
   * Places a node's children and everything below them on one side of it
   *
   * @param {string[]} children Children to place, from top to bottom
   * @param {{x: number, y: number}} center Center of their parent
   * @param {number} parentWidth Width of their parent
   * @param {number} direction 1 to place them on the right, -1 on the left
   * @param {Map<string, {x: number, y: number}>} centers Center of each placed node
   */
  const place = (children, center, parentWidth, direction, centers) => {
    const total =
      children.reduce((sum, child) => sum + height(child), 0) +
      GAP_Y * Math.max(children.length - 1, 0);
    let top = center.y - total / 2;
    for (const child of children) {
      const childCenter = {
        x:
          center.x +
          direction * (parentWidth / 2 + GAP_X + sizeOf(child).width / 2),
        y: top + height(child) / 2,
      };
      centers.set(child, childCenter);
      place(
        tree.childrenOf(child),
        childCenter,
        sizeOf(child).width,
        direction,
        centers,
      );
      top += height(child) + GAP_Y;
    }
  };
  return { height, place };
}

/**
 * Route of a branch, leaving its parent at the side facing the child and entering the child at
 * its side facing the parent, drawn as a smooth curve
 *
 * @param {Object} parent Box of the parent, anchored at its top-left corner
 * @param {Object} child Box of the child, anchored at its top-left corner
 * @returns {{x: number, y: number}[]}
 */
function branchRoute(parent, child) {
  const parentCenter = parent.x + parent.width / 2;
  const childCenter = child.x + child.width / 2;
  const direction = childCenter >= parentCenter ? 1 : -1;
  const start = {
    x: parentCenter + (direction * parent.width) / 2,
    y: parent.y + parent.height / 2,
  };
  const end = {
    x: childCenter - (direction * child.width) / 2,
    y: child.y + child.height / 2,
  };
  const middle = (start.x + end.x) / 2;
  return [start, { x: middle, y: start.y }, { x: middle, y: end.y }, end];
}

// Room between ideas next to each other, between an idea and its children, and kept clear around
// every idea when branches are pushed apart.
const RADIAL_GAP = 16;
const RADIAL_CLEARANCE = 40;
const CLEAR_MARGIN = 12;
// Widest fan of an idea's children, and how far a branch is pushed out per step and at most.
const WIDEST_FAN = (Math.PI * 5) / 6;
const PUSH_STEP = 12;
const MAX_PASSES = 40;

/**
 * Half of a box measured along a direction
 *
 * @param {{width: number, height: number}} size Size of the box
 * @param {number} angle Direction, in radians
 * @returns {number}
 */
function along({ width, height }, angle) {
  return (
    Math.abs((width / 2) * Math.cos(angle)) +
    Math.abs((height / 2) * Math.sin(angle))
  );
}

/**
 * A box measured across a direction
 *
 * @param {{width: number, height: number}} size Size of the box
 * @param {number} angle Direction, in radians
 * @returns {number}
 */
function across({ width, height }, angle) {
  return Math.abs(width * Math.sin(angle)) + Math.abs(height * Math.cos(angle));
}

/**
 * Centers of the ideas of a mindmap laid out radially, the root in the middle and its branches
 * around it, clockwise from the top
 *
 * The branches of the root share the circle by how many leaves each has. Every other idea fans its
 * children out from itself, around the direction it points in, so they stay close to it. Branches
 * that end up overlapping each other are then pushed outward, a step at a time, until they are
 * clear.
 *
 * @param {Object} tree Tree of the mindmap
 * @param {(id: string) => {width: number, height: number}} sizeOf Size of each node
 * @param {Map<string, {x: number, y: number}>} centers Center of each placed node
 * @returns {void}
 */
function placeRadially(tree, sizeOf, centers) {
  const leaves = new Map();
  const leafCount = (id) => {
    if (!leaves.has(id)) {
      const children = tree.childrenOf(id);
      leaves.set(
        id,
        children.length === 0
          ? 1
          : children.reduce((sum, child) => sum + leafCount(child), 0),
      );
    }
    return leaves.get(id);
  };
  const directions = new Map();

  // Places children at their angles, each as far from its parent as it needs to clear it, and
  // further when the fan is too tight for the children to sit next to each other.
  const placeChildren = (parent, children, angles) => {
    const from = centers.get(parent);
    const reach = (child, angle) =>
      along(sizeOf(parent), angle) +
      along(sizeOf(child), angle) +
      RADIAL_CLEARANCE;
    let distance = Math.max(...children.map((c, i) => reach(c, angles[i])));
    for (let i = 1; i < children.length; i++) {
      const turn = Math.abs(angles[i] - angles[i - 1]) || 0.01;
      const width =
        (across(sizeOf(children[i]), angles[i]) +
          across(sizeOf(children[i - 1]), angles[i - 1])) /
          2 +
        RADIAL_GAP;
      distance = Math.max(distance, width / turn);
    }
    children.forEach((child, i) => {
      directions.set(child, angles[i]);
      centers.set(child, {
        x: from.x + Math.cos(angles[i]) * distance,
        y: from.y + Math.sin(angles[i]) * distance,
      });
      fan(child);
    });
  };
  // Spreads an idea's children around the direction it points in, wider for more children, each
  // with a share of the fan as large as its share of the leaves.
  const fan = (id) => {
    const children = tree.childrenOf(id);
    if (children.length === 0) return;
    const total = children.reduce((sum, c) => sum + leafCount(c), 0);
    const spread = Math.min(WIDEST_FAN, (Math.PI / 3) * children.length);
    const start = directions.get(id) - spread / 2;
    let cumulative = 0;
    const angles = children.map((child) => {
      const share = leafCount(child) / total;
      const angle = start + spread * (cumulative + share / 2);
      cumulative += share;
      return angle;
    });
    placeChildren(id, children, angles);
  };

  centers.set(tree.root, { x: 0, y: 0 });
  const branches = tree.childrenOf(tree.root);
  const total = branches.reduce((sum, c) => sum + leafCount(c), 0);
  let cumulative = 0;
  const angles = branches.map((child) => {
    const share = leafCount(child) / total;
    const angle = -Math.PI / 2 + 2 * Math.PI * (cumulative + share / 2);
    cumulative += share;
    return angle;
  });
  if (branches.length > 0) placeChildren(tree.root, branches, angles);
  separateBranches(tree, sizeOf, centers, directions);
}

/**
 * Pushes branches outward until no two ideas overlap
 *
 * Of two overlapping ideas, the one further from the root moves with everything below it, along
 * the direction it points in.
 *
 * @param {Object} tree Tree of the mindmap
 * @param {(id: string) => {width: number, height: number}} sizeOf Size of each node
 * @param {Map<string, {x: number, y: number}>} centers Center of each placed node
 * @param {Map<string, number>} directions Direction each idea points in from its parent
 * @returns {void}
 */
function separateBranches(tree, sizeOf, centers, directions) {
  const below = new Map();
  const branchOf = (id) => {
    if (!below.has(id))
      below.set(id, [id, ...tree.childrenOf(id).flatMap(branchOf)]);
    return below.get(id);
  };
  const ids = [...centers.keys()];
  const isAbove = (a, b) => branchOf(a).includes(b);
  const overlap = (a, b) => {
    const ca = centers.get(a);
    const cb = centers.get(b);
    const sa = sizeOf(a);
    const sb = sizeOf(b);
    return (
      Math.abs(ca.x - cb.x) < (sa.width + sb.width) / 2 + CLEAR_MARGIN &&
      Math.abs(ca.y - cb.y) < (sa.height + sb.height) / 2 + CLEAR_MARGIN
    );
  };
  const distance = (id) => Math.hypot(centers.get(id).x, centers.get(id).y);
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let moved = false;
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const [a, b] = [ids[i], ids[j]];
        if (isAbove(a, b) || isAbove(b, a) || !overlap(a, b)) continue;
        // The idea further out moves, and it moves the branch of the root's child it is in when
        // it is the root's child itself, so the root keeps its branches close.
        const mover = distance(a) > distance(b) ? a : b;
        if (mover === tree.root) continue;
        const angle = directions.get(mover);
        for (const id of branchOf(mover)) {
          const c = centers.get(id);
          centers.set(id, {
            x: c.x + Math.cos(angle) * PUSH_STEP,
            y: c.y + Math.sin(angle) * PUSH_STEP,
          });
        }
        moved = true;
      }
    if (!moved) return;
  }
}

/**
 * Positioned model of a tree, from where an arrangement puts the middle of each node
 *
 * @param {Object} graph Graph to lay out, see layOut
 * @param {(tree: Object, sizeOf: Function, centers: Map) => void} arrange Sets the center of each
 * node in the tree
 * @param {(parent: Object, child: Object) => {x: number, y: number}[]} routeOf Route of a branch
 * between two boxes
 * @param {string} edgeCurve How the routes are drawn
 * @returns {Object}
 */
function layOutTree(graph, arrange, routeOf, edgeCurve) {
  // Every relation of a graph that is laid out this way is a branch.
  const tree = mindmapTree({
    nodes: graph.nodes,
    edges: graph.edges.map((edge) => ({ ...edge, relation: BRANCH })),
  });
  const sizeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const centers = new Map();
  if (tree.root) arrange(tree, (id) => sizeById.get(id), centers);

  // Every node that isn't in the tree (if any) waits below it.
  const boxes = graph.nodes.map(({ id, width, height }) => {
    const center = centers.get(id) ?? { x: 0, y: 0 };
    return {
      id,
      x: center.x - width / 2,
      y: center.y - height / 2,
      width,
      height,
    };
  });
  const left = Math.min(...boxes.map((b) => b.x), 0);
  const top = Math.min(...boxes.map((b) => b.y), 0);
  const nodes = boxes.map((b) => ({
    ...b,
    x: b.x - left + MARGIN,
    y: b.y - top + MARGIN,
  }));
  const boxById = new Map(nodes.map((b) => [b.id, b]));
  return {
    nodes,
    subgraphs: [],
    edges: graph.edges.map((edge) => ({
      id: edge.id,
      points: routeOf(boxById.get(edge.source), boxById.get(edge.target)),
      labelPos: null,
    })),
    edgeCurve,
  };
}

/**
 * Middle of a box
 *
 * @param {{x: number, y: number, width: number, height: number}} box Box, anchored at its top-left
 * corner
 * @returns {{x: number, y: number}}
 */
function centerOf(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// Lays a tree out with its root in the middle, see placeRadially, and each branch a straight line
// from the middle of a node to the middle of its child.
export const RadialLayout = {
  name: "radial",
  label: "Radial",
  previewsMoves: true,
  layout: (graph) =>
    layOutTree(
      graph,
      placeRadially,
      (parent, child) => [centerOf(parent), centerOf(child)],
      "linear",
    ),
};

// Lays a tree out with its root on the left and every branch going right, each node's children
// beside it and stacked around its middle, with each branch a curve from side to side.
export const TidyTreeLayout = {
  name: "tidy-tree",
  label: "Tidy tree",
  previewsMoves: true,
  layout: (graph) =>
    layOutTree(
      graph,
      (tree, sizeOf, centers) => {
        const center = { x: 0, y: 0 };
        centers.set(tree.root, center);
        branchLayout(tree, sizeOf).place(
          tree.childrenOf(tree.root),
          center,
          sizeOf(tree.root).width,
          1,
          centers,
        );
      },
      branchRoute,
      "basis",
    ),
};
