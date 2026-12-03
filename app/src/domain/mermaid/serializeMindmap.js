import {
  MINDMAP_NODE_TYPES,
  mindmapTree,
  plainText,
  readableText,
  themeFromSectionColors,
} from "../mindmap";
import { frontMatterLines } from "./frontMatter";
import { paletteFromCss, paletteToCss } from "./mindmapPalette";
import { colorsKey } from "./parseMindmap";
import { HEADERS, statementKey, writeWithKept } from "./keptSource";

// Brackets each node type is written in, around its text.
const BRACKETS = {
  [MINDMAP_NODE_TYPES.Square]: ["[", "]"],
  [MINDMAP_NODE_TYPES.Rounded]: ["(", ")"],
  [MINDMAP_NODE_TYPES.Circle]: ["((", "))"],
  [MINDMAP_NODE_TYPES.Cloud]: [")", "("],
  [MINDMAP_NODE_TYPES.Bang]: ["))", "(("],
  [MINDMAP_NODE_TYPES.Hexagon]: ["{{", "}}"],
};

// Spaces each level of the tree is indented by.
const INDENT = "  ";

/**
 * Text of a node with a shape, inside its brackets
 *
 * Text over several lines is written as a markdown string, text with brackets or quotes in quotes.
 *
 * @param {string} label Label of the node
 * @returns {string}
 */
function shapedText(label) {
  if (label.includes("\n")) return `"\`${label}\`"`;
  if (/[()[\]{}"]/.test(label)) return `"${label.replace(/"/g, "#quot;")}"`;
  return label;
}

/**
 * Text of a plain node, which is written without brackets, so brackets in it are written as
 * entities
 *
 * @param {string} label Label of the node
 * @returns {string}
 */
function plainNodeText(label) {
  return plainText(label).replace(/[()[\]{}]/g, (c) => `#${c.charCodeAt(0)};`);
}

/**
 * Lines that write a node, its icon and its classes
 *
 * @param {Object} node Node of the mindmap
 * @param {number} depth Depth of the node, 0 for the root
 * @returns {{text: string, key: string|null}[]}
 */
function nodeLines(node, depth) {
  const indent = INDENT.repeat(depth + 1);
  const brackets = BRACKETS[node.type];
  // The idea's color comes first among its classes.
  const classes = [node.className, node.classes].filter(Boolean).join(" ");
  const text = brackets
    ? `${node.id}${brackets[0]}${shapedText(node.label)}${brackets[1]}`
    : plainNodeText(node.label);
  return [
    { text: `${indent}${text}`, key: statementKey(text) },
    ...(node.icon
      ? [{ text: `${indent}${INDENT}::icon(${node.icon})`, key: null }]
      : []),
    ...(classes
      ? [{ text: `${indent}${INDENT}:::${classes}`, key: null }]
      : []),
  ];
}

// Theme variables of the section colors, which the colors of the graph model take the place of.
const SECTION_VARIABLES = /^(git0|gitBranchLabel0|cScale\d+|cScaleLabel\d+)$/;

/**
 * Front matter with the colors of a mindmap, or nothing when they are the ones its text has
 *
 * The section colors go to the theme, and the palette to the theme's CSS, each color as a class
 * with a text color that reads well on it. Mermaid only takes theme variables from the base theme,
 * so a mindmap with section colors uses it. The rest of the front matter stays as it is.
 *
 * @param {Object} graphModel Graph model of the mindmap
 * @returns {string[]|undefined} Lines of the front matter (if it changed)
 */
function changedFrontMatter(graphModel) {
  const colors = graphModel.sectionColors ?? {};
  const palette = graphModel.classDefs ?? [];
  if (colorsKey(colors, palette) === graphModel.savedColors) return undefined;
  const frontMatter = graphModel.frontMatter ?? {
    title: graphModel.title,
    config: graphModel.config,
  };
  const config = frontMatter.config ?? {};
  const otherVariables = Object.fromEntries(
    Object.entries(config.themeVariables ?? {}).filter(
      ([key]) => !SECTION_VARIABLES.test(key),
    ),
  );
  const hasColors = Object.keys(colors).length > 0;
  const { otherCss } = paletteFromCss(config.themeCSS);
  // An earlier Reef wrote the palette under reef and colors, which the theme's CSS replaces.
  const { colors: _, ...otherReef } = frontMatter.reef ?? {};
  return frontMatterLines({
    ...frontMatter,
    reef: otherReef,
    config: {
      ...config,
      ...(hasColors && { theme: "base" }),
      themeVariables: {
        ...otherVariables,
        ...themeFromSectionColors(colors),
      },
      themeCSS: paletteToCss(
        palette.map((c) => ({
          name: c.name,
          style: {
            fill: c.style.fill,
            color: readableText(c.style.fill, c.style.color),
          },
        })),
        otherCss,
      ),
    },
  });
}

/**
 * Serializes a mindmap graph model to Mermaid source text
 *
 * Writes the root, then each node below its parent, indented one level deeper, in the order of
 * the graph's nodes. A node's icon and classes follow it. Colors picked for the sections are written
 * to the front matter's theme, and the palette to the theme's CSS.
 *
 * With the text the diagram had before, what its graph model doesn't hold is kept, the front matter
 * and anything else above the header, the header itself, and every comment, above what it was
 * above.
 *
 * @param {Object} graphModel Graph model of the mindmap
 * @param {string} [previousSource] Text the diagram had before (if any)
 * @returns {string}
 */
export function serializeMindmap(graphModel, previousSource = "") {
  const { root, childrenOf } = mindmapTree(graphModel);
  const byId = new Map(graphModel.nodes.map((n) => [n.id, n]));
  const lines = [];
  const walk = (id, depth) => {
    lines.push(...nodeLines(byId.get(id), depth));
    childrenOf(id).forEach((child) => walk(child, depth + 1));
  };
  if (root) walk(root, 0);
  return writeWithKept([lines], {
    previousSource,
    header: HEADERS.Mindmap,
    defaultHeader: "mindmap",
    frontMatter: changedFrontMatter(graphModel),
  });
}
