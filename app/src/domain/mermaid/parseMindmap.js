import {
  BRANCH,
  freeId,
  MINDMAP_NODE_TYPES,
  readableText,
  sectionColorsFromTheme,
  sectionOf,
} from "../mindmap";
import { decodeEntities } from "./entities";
import { readFrontMatter } from "./frontMatter";
import { paletteFromCss } from "./mindmapPalette";

// Node type of each shape Mermaid's mindmap parser gives.
const TYPES = {
  default: MINDMAP_NODE_TYPES.Plain,
  rounded: MINDMAP_NODE_TYPES.Rounded,
  rect: MINDMAP_NODE_TYPES.Square,
  circle: MINDMAP_NODE_TYPES.Circle,
  cloud: MINDMAP_NODE_TYPES.Cloud,
  bang: MINDMAP_NODE_TYPES.Bang,
  hexagon: MINDMAP_NODE_TYPES.Hexagon,
};

/**
 * Label as Mermaid gives it, with its line breaks as newlines and its entities as characters
 *
 * @param {string} text Text from Mermaid's parser
 * @returns {string}
 */
function plainLabel(text) {
  return decodeEntities((text ?? "").replace(/<br\s*\/?>/gi, "\n"));
}

/**
 * Colors of a palette an earlier Reef wrote under reef and colors in the front matter
 *
 * @param {Object|null} frontMatter Front matter of the mindmap (if it can be read)
 * @returns {{name: string, style: {fill: string, color: string}}[]}
 */
function earlierPalette(frontMatter) {
  return Object.entries(frontMatter?.reef?.colors ?? {})
    .map(([name, value]) => {
      const fill = typeof value === "object" ? value.fill : value;
      if (typeof fill !== "string") return null;
      const color = typeof value === "object" ? value.color : undefined;
      return { name, style: { fill, color: readableText(fill, color) } };
    })
    .filter(Boolean);
}

/**
 * What a mindmap's colors are, to tell whether an edit changed them
 *
 * @param {Object} sectionColors Fill and text color of each section with a color, by section
 * @param {Object[]} palette Colors of the palette
 * @returns {string}
 */
export function colorsKey(sectionColors, palette) {
  return JSON.stringify({
    sectionColors,
    palette: palette.map((c) => [c.name, c.style.fill, c.style.color]),
  });
}

/**
 * Graph model of a mindmap
 *
 * Every node is a node of the graph, in the order the text writes them, and every node but the
 * root has a branch from its parent. A node keeps its icon and classes. A plain node is named by
 * its text, and a node whose name is taken gets a number after it.
 *
 * Mermaid colors a mindmap by section, each branch of the root in its own, or by depth. The
 * colors are the theme's, in the front matter. A section the theme gives no color has none, and
 * there are no colors of Reef's own. Each node and the branch to it take the color of their
 * section. Reef's own colors are the mindmap's palette, its class definitions, written as CSS in
 * the front matter's themeCSS. An idea with one of them among its classes, after :::, has that color
 * as its class and is drawn in it. The front matter can also lay the mindmap out as a tidy tree.
 *
 * @param {Object} model Mermaid's model of the mindmap
 * @param {Object} [context] The configuration of the front matter
 * @param {Object} [context.config] Configuration of the front matter
 * @returns {Object}
 */
export function extractMindmapModel(model, { source = "", config = {} } = {}) {
  const isByDepth = config.mindmap?.colorBy === "depth";
  const sectionColors = sectionColorsFromTheme(config.themeVariables);
  const frontMatter = readFrontMatter(source);
  const { palette: cssPalette } = paletteFromCss(
    frontMatter?.config?.themeCSS ?? config.themeCSS,
  );
  const earlier = earlierPalette(frontMatter);
  const palette = [
    ...cssPalette,
    ...earlier.filter((c) => !cssPalette.some((css) => css.name === c.name)),
  ];
  const isColor = (name) => palette.some((c) => c.name === name);
  const nodes = [];
  const edges = [];
  const taken = new Set();
  const walk = (item, parentId, depth) => {
    const id = freeId(taken, plainLabel(item.id).replace(/\n/g, "<br>"));
    taken.add(id);
    // The first class that is a color of the palette is the idea's color, and its other classes
    // are kept as they are.
    const className = item.classes.find(isColor) ?? null;
    const others = item.classes.filter((c) => c !== className);
    nodes.push({
      id,
      label: plainLabel(item.label),
      type: TYPES[item.shape] ?? MINDMAP_NODE_TYPES.Plain,
      role: depth === 0 ? "Root" : null,
      core: depth === 0,
      icon: item.icon?.text ?? null,
      classes: others.length > 0 ? others.join(" ") : null,
      style: null,
      className,
      parent: null,
    });
    if (parentId !== null)
      edges.push({
        id: `B_${parentId}_${id}`,
        source: parentId,
        target: id,
        relation: BRANCH,
        label: null,
        depth,
      });
    item.children.forEach((child) => walk(model.nodes[child], id, depth + 1));
  };
  const root = model.nodes[0];
  if (root) walk(root, null, 0);

  // Theme colors of a section that are colors of an earlier palette become those colors' classes on
  // the ideas of the section without a color of their own.
  const tree = { nodes, edges };
  const savedColors =
    earlier.length > 0 ? null : colorsKey(sectionColors, cssPalette);
  // A color of the earlier palette that the theme's CSS has by name too is found by its earlier
  // fill as well.
  const sectionClass = (section) => {
    if (earlier.length === 0) return null;
    const fill = sectionColors[section]?.fill;
    return (
      [...palette, ...earlier].find((c) => c.style.fill === fill)?.name ?? null
    );
  };
  const classed = nodes.map((node) => {
    const section = sectionOf(tree, node.id, isByDepth);
    return node.className || !sectionClass(section)
      ? node
      : { ...node, className: sectionClass(section) };
  });
  const keptSections = Object.fromEntries(
    Object.entries(sectionColors).filter(([section]) => !sectionClass(section)),
  );

  // Each idea, and the branch to it, takes the color of its class, or else of its section, when it
  // has one.
  const colorOf = (node) =>
    palette.find((c) => c.name === node.className)?.style ??
    keptSections[sectionOf(tree, node.id, isByDepth)] ??
    null;
  const colored = classed.map((node) => ({ ...node, style: colorOf(node) }));
  const fillOf = new Map(colored.map((n) => [n.id, n.style?.fill ?? null]));
  return {
    nodes: colored,
    edges: edges.map((edge) => ({ ...edge, stroke: fillOf.get(edge.target) })),
    subgraphs: [],
    classDefs: palette,
    config,
    frontMatter,
    sectionColors: keptSections,
    savedColors,
    ...(isByDepth && { colorsByDepth: true }),
    layoutStyle: config.layout === "tidy-tree" ? "tidy-tree" : "radial",
  };
}
