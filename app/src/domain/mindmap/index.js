// Node types of a mindmap, by the shape Mermaid draws them in. A plain node is only its text.
export const MINDMAP_NODE_TYPES = {
  Plain: "Plain",
  Square: "Square",
  Rounded: "Rounded",
  Circle: "Circle",
  Cloud: "Cloud",
  Bang: "Bang",
  Hexagon: "Hexagon",
};

// Node types in the order the mindmap inspector offers them.
export const PICKABLE_MINDMAP_TYPES = Object.values(MINDMAP_NODE_TYPES);

// Relation between a node of a mindmap and each of its children.
export const BRANCH = "branch";

// Label of a new node of a mindmap.
const NEW_IDEA = "New idea";

/**
 * Whether a node belongs to a mindmap
 *
 * @param {Object} [node] Node of a graph model (if any)
 * @returns {boolean}
 */
export function isMindmapNode(node) {
  return !!node && node.type in MINDMAP_NODE_TYPES;
}

/**
 * Tree of a mindmap, with its root and each node's parent and children in their order
 *
 * The children of a node are in the order the nodes of the graph are in.
 *
 * @param {Object} graph Graph model of the mindmap
 * @returns {{root: string|null, parentOf: Map<string, string>, childrenOf: (id: string) => string[]}}
 */
export function mindmapTree(graph) {
  const parentOf = new Map(
    graph.edges
      .filter((e) => e.relation === BRANCH)
      .map((e) => [e.target, e.source]),
  );
  const children = new Map();
  for (const node of graph.nodes) {
    const parent = parentOf.get(node.id);
    if (parent === undefined) continue;
    children.set(parent, [...(children.get(parent) ?? []), node.id]);
  }
  const root = graph.nodes.find((n) => !parentOf.has(n.id))?.id ?? null;
  return {
    root,
    parentOf,
    childrenOf: (id) => children.get(id) ?? [],
  };
}

/**
 * Ids of a node and every node below it, in the order of the graph's nodes
 *
 * @param {Object} graph Graph model of the mindmap
 * @param {string} id Node at the top of the branch
 * @returns {string[]}
 */
export function branchIds(graph, id) {
  const { childrenOf } = mindmapTree(graph);
  const ids = [];
  const walk = (current) => {
    ids.push(current);
    childrenOf(current).forEach(walk);
  };
  walk(id);
  return ids;
}

/**
 * Id that no node has yet, made from a wish and a number after it when the wish is taken
 *
 * @param {Set<string>|string[]} taken Ids that are taken
 * @param {string} wish Id to start from
 * @returns {string}
 */
export function freeId(taken, wish) {
  const ids = new Set(taken);
  if (!ids.has(wish)) return wish;
  let n = 2;
  while (ids.has(`${wish}_${n}`)) n++;
  return `${wish}_${n}`;
}

/**
 * Id a node of a mindmap gets from its node type and label
 *
 * A plain node is written as only its text, so Mermaid names it by its text. A node with a shape
 * is written with an id of its own, which has to be a plain name.
 *
 * @param {string} type Node type
 * @param {string} label Label of the node
 * @param {string} currentId Id the node has now
 * @param {string[]} taken Ids other nodes have
 * @returns {string}
 */
export function mindmapNodeId(type, label, currentId, taken) {
  if (type === MINDMAP_NODE_TYPES.Plain) return freeId(taken, plainText(label));
  if (/^[A-Za-z_][\w-]*$/.test(currentId) && !taken.includes(currentId))
    return currentId;
  const name = label.replace(/[^\w]+/g, "_").replace(/^_+|_+$/g, "") || "idea";
  return freeId(taken, /^[A-Za-z_]/.test(name) ? name : `n_${name}`);
}

/**
 * Text of a plain node as Mermaid names it, which is the label written on one line
 *
 * @param {string} label Label of the node
 * @returns {string}
 */
export function plainText(label) {
  return label.replace(/\n/g, "<br>");
}

/**
 * Label for a new node of a mindmap that no node has yet, such as New idea or New idea 2
 *
 * @param {Object[]} nodes Nodes of the mindmap
 * @returns {string}
 */
export function newIdeaLabel(nodes) {
  const labels = new Set(nodes.map((n) => n.label));
  if (!labels.has(NEW_IDEA)) return NEW_IDEA;
  let n = 2;
  while (labels.has(`${NEW_IDEA} ${n}`)) n++;
  return `${NEW_IDEA} ${n}`;
}

// Longest line of a mindmap label before it wraps, in characters.
const WRAP_AT = 30;

/**
 * Parts of a line of markdown, with **bold** and *italic* text marked
 *
 * @param {string} line Line of a label
 * @returns {{text: string, bold: boolean, italic: boolean}[]}
 */
export function markdownParts(line) {
  return line
    .split(/(\*\*[^*]+\*\*|\*[^*]+\*)/)
    .filter(Boolean)
    .map((part) => {
      if (/^\*\*[^*]+\*\*$/.test(part))
        return { text: part.slice(2, -2), bold: true, italic: false };
      if (/^\*[^*]+\*$/.test(part))
        return { text: part.slice(1, -1), bold: false, italic: true };
      return { text: part, bold: false, italic: false };
    });
}

/**
 * Lines a mindmap label is shown on, its own lines each wrapped at a word when it is long
 *
 * A plain node written as a markdown string shows without its quotes and backticks.
 *
 * @param {string} label Label of the node
 * @returns {string[]}
 */
export function shownLines(label) {
  const text = label.replace(/^"`([\s\S]*)`"$/, "$1");
  return text.split("\n").flatMap((line) => {
    const lines = [];
    let current = "";
    for (const word of line.split(" ")) {
      const next = current ? `${current} ${word}` : word;
      if (current && shownLength(next) > WRAP_AT) {
        lines.push(current);
        current = word;
      } else {
        current = next;
      }
    }
    lines.push(current);
    return lines;
  });
}

/**
 * Number of characters a line of markdown shows, without its markers
 *
 * @param {string} line Line of a label
 * @returns {number}
 */
export function shownLength(line) {
  return markdownParts(line).reduce((sum, part) => sum + part.text.length, 0);
}

// Mermaid colors the branches of a mindmap in this many sections, and starts again after the last.
export const SECTION_COUNT = 11;

/**
 * Section of a node of a mindmap, which its color comes from
 *
 * The root has a section of its own. Every other node is in the section of the branch of the root
 * it is in, or with colors by depth, in the section of its depth.
 *
 * @param {Object} graph Graph model of the mindmap
 * @param {string} id Node to find the section of
 * @param {boolean} [isByDepth] Whether the mindmap is colored by depth
 * @returns {"root"|number|null} The section, or null for a node that isn't in the tree
 */
export function sectionOf(graph, id, isByDepth = false) {
  const tree = mindmapTree(graph);
  if (id === tree.root) return "root";
  let top = id;
  let depth = 0;
  while (tree.parentOf.has(top) && tree.parentOf.get(top) !== tree.root) {
    top = tree.parentOf.get(top);
    depth++;
  }
  if (!tree.parentOf.has(top)) return null;
  if (isByDepth) return depth % SECTION_COUNT;
  return tree.childrenOf(tree.root).indexOf(top) % SECTION_COUNT;
}

/**
 * Text color that reads well on a fill, dark on a light fill and white on a dark one
 *
 * @param {string} fill Fill as a hex color, such as #5c1a3b
 * @returns {string}
 */
export function contrastingText(fill) {
  const hex = fill.replace("#", "");
  const full =
    hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex.slice(0, 6);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  if ([r, g, b].some(Number.isNaN)) return "#ffffff";
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#1a2630" : "#ffffff";
}

/**
 * Colors of the sections of a mindmap from the theme variables of its front matter
 *
 * The root's color is the theme's git0, and each section's its cScale with the section's number.
 * A section without a color in the theme has none.
 *
 * @param {Object} [themeVariables] Theme variables of the front matter (if any)
 * @returns {Object} Fill and text color of each section with a color, by section
 */
export function sectionColorsFromTheme(themeVariables = {}) {
  const colors = {};
  const add = (section, fill, text) => {
    if (fill) colors[section] = { fill, color: text ?? contrastingText(fill) };
  };
  add("root", themeVariables.git0, themeVariables.gitBranchLabel0);
  for (let i = 0; i < SECTION_COUNT; i++)
    add(i, themeVariables[`cScale${i}`], themeVariables[`cScaleLabel${i}`]);
  return colors;
}

/**
 * Theme variables that give a mindmap's sections their colors, the inverse of
 * sectionColorsFromTheme
 *
 * @param {Object} colors Fill and text color of each section with a color, by section
 * @returns {Object}
 */
export function themeFromSectionColors(colors) {
  return Object.fromEntries(
    Object.entries(colors).flatMap(([section, { fill, color }]) =>
      section === "root"
        ? [
            ["git0", fill],
            ["gitBranchLabel0", color],
          ]
        : [
            [`cScale${section}`, fill],
            [`cScaleLabel${section}`, color],
          ],
    ),
  );
}

/**
 * Relative luminance of a hex color, from 0 for black to 1 for white
 *
 * @param {string} hex Hex color, such as #5c1a3b
 * @returns {number|null} The luminance, or null for text that isn't a hex color
 */
function luminance(hex) {
  const digits = hex.replace("#", "");
  const full =
    digits.length === 3
      ? [...digits].map((c) => c + c).join("")
      : digits.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Text color for a fill, the preferred one when it is easy to read on it, and else one that is
 *
 * @param {string} fill Fill as a hex color
 * @param {string} [preferred] Text color asked for (if any)
 * @returns {string}
 */
export function readableText(fill, preferred) {
  const back = luminance(fill);
  const front = preferred ? luminance(preferred) : null;
  if (back === null || front === null) return contrastingText(fill);
  const ratio = (Math.max(back, front) + 0.05) / (Math.min(back, front) + 0.05);
  return ratio >= 3 ? preferred : contrastingText(fill);
}

// Style classes of Font Awesome, one of which an icon of its own has, such as fa in fa fa-book.
const FONT_AWESOME_STYLES = /^(fa|fas|far|fab|fa-(solid|regular|brands))$/;

/**
 * Whether an icon is a Font Awesome icon, which Reef can draw
 *
 * @param {string} icon Icon as written, such as fa fa-book or mdi mdi-skull-outline
 * @returns {boolean}
 */
export function isFontAwesome(icon) {
  return icon.split(/\s+/).some((name) => FONT_AWESOME_STYLES.test(name));
}
