import { HEADERS, writeWithKept } from "./keptSource";
import { bracketsOfNodeType } from "./mermaidShapes";

// Mermaid arrow of each flowchart relation.
const RELATION_ARROWS = {
  arrow: "-->",
  open: "---",
  dotted: "-.->",
  thick: "==>",
};

// Text Mermaid reads as syntax in an unquoted label, such as brackets or a slash or backslash at
// either end, which Mermaid reads as the brackets of another shape. Labels with any of it are quoted.
const NEEDS_QUOTING = /["[\]{}|()]|^[/\\]|[/\\]$/;

/**
 * Label as Mermaid text, with newlines as line breaks and quoted when needed
 *
 * Mermaid refuses empty brackets, so an empty label is written as a quoted space, which Mermaid
 * reads back as an empty label. A # that would start an entity, such as `#quot;`, is written as an
 * entity itself, so the label reads back the same.
 *
 * @param {string} label Label to write
 * @returns {string}
 */
function labelText(label) {
  if (label.trim() === "") return '" "';
  const text = label.replace(/\n/g, "<br/>").replace(/#(?=\w+;)/g, "#35;");
  return NEEDS_QUOTING.test(text) ? `"${text.replace(/"/g, "#quot;")}"` : text;
}

// Each written line comes with the key of what it declares, as statementKey gives it, so kept
// comments can be written back above it.

function serializeNode(node, indent) {
  const [open, close] = bracketsOfNodeType(node.type);
  const classSuffix = node.className ? `:::${node.className}` : "";
  return {
    text: `${indent}${node.id}${open}${labelText(node.label)}${close}${classSuffix}`,
    key: `node:${node.id}`,
  };
}

function serializeEdge(edge) {
  const arrow = RELATION_ARROWS[edge.relation] ?? RELATION_ARROWS.arrow;
  const label = edge.label ? `|${labelText(edge.label)}|` : "";
  return {
    text: `    ${edge.source} ${arrow}${label} ${edge.target}`,
    key: `edge:${edge.source}->${edge.target}`,
  };
}

/**
 * Lines for the nodes and subgraphs in a subgraph, or at the top when parent is null
 *
 * Nodes come first, then each subgraph with its own content indented below it.
 *
 * @param {Object} graphModel Graph model of the flowchart
 * @param {string|null} parent Subgraph to write the content of, or null for the top
 * @param {string} indent Indentation of the lines
 * @returns {{text: string, key: string|null}[]}
 */
function serializeContent(graphModel, parent, indent) {
  const nodes = graphModel.nodes
    .filter((node) => (node.parent ?? null) === parent)
    .map((node) => serializeNode(node, indent));
  const subgraphs = (graphModel.subgraphs ?? [])
    .filter((subgraph) => (subgraph.parent ?? null) === parent)
    .flatMap((subgraph) => {
      const title =
        subgraph.label === subgraph.id ? "" : ` [${labelText(subgraph.label)}]`;
      return [
        {
          text: `${indent}subgraph ${subgraph.id}${title}`,
          key: `subgraph:${subgraph.id}`,
        },
        ...(subgraph.direction
          ? [
              {
                text: `${indent}    direction ${subgraph.direction}`,
                key: null,
              },
            ]
          : []),
        ...serializeContent(graphModel, subgraph.id, `${indent}    `),
        { text: `${indent}end`, key: null },
      ];
    });
  return [...nodes, ...subgraphs];
}

// Writes every class definition, including ones no node uses, so they're kept on the next parse.
function serializeClassDefs(classDefs) {
  return classDefs.map(({ name, style }) => {
    const decl = Object.entries(style)
      .map(([prop, value]) => `${prop}:${value}`)
      .join(",");
    return { text: `    classDef ${name} ${decl}`, key: `classDef:${name}` };
  });
}

/**
 * Lines that give nodes and subgraphs their own style, and subgraphs their class
 *
 * A node's class is written with the node, but Mermaid only reads a subgraph's class from a class
 * statement.
 *
 * @param {Object} graphModel Graph model of the flowchart
 * @returns {{text: string, key: string|null}[]}
 */
function serializeStyles(graphModel) {
  const styleLine = (id, style) => ({
    text: `    style ${id} ${Object.entries(style)
      .map(([prop, value]) => `${prop}:${value}`)
      .join(",")}`,
    key: `node:${id}`,
  });
  const subgraphs = graphModel.subgraphs ?? [];
  return [
    ...graphModel.nodes
      .filter((node) => node.ownStyle)
      .map((node) => styleLine(node.id, node.ownStyle)),
    ...subgraphs
      .filter((subgraph) => subgraph.style)
      .map((subgraph) => styleLine(subgraph.id, subgraph.style)),
    ...subgraphs
      .filter((subgraph) => subgraph.className)
      .map((subgraph) => ({
        text: `    class ${subgraph.id} ${subgraph.className}`,
        key: `node:${subgraph.id}`,
      })),
  ];
}

/**
 * Serializes a flowchart graph model to Mermaid source text
 *
 * Writes class definitions, then nodes and subgraphs, then edges, then the styles of nodes and
 * subgraphs and the classes of subgraphs, with a blank line between sections and empty sections
 * left out. A subgraph's direction is written inside it. Newlines in labels are written as line
 * breaks.
 *
 * With the text the diagram had before, what its graph model doesn't hold is kept, the front matter
 * and anything else above the header, the header itself, and every comment. A comment is written
 * above the node, relation, subgraph or class it was above, and a comment whose item is gone, or
 * that came after the last statement, at the end.
 *
 * @param {Object} graphModel Graph model of the flowchart
 * @param {string} [previousSource] Text the diagram had before (if any)
 * @returns {string}
 */
export function serializeFlowchart(graphModel, previousSource = "") {
  return writeWithKept(
    [
      serializeClassDefs(graphModel.classDefs ?? []),
      serializeContent(graphModel, null, "    "),
      graphModel.edges.map(serializeEdge),
      serializeStyles(graphModel),
    ],
    {
      previousSource,
      header: HEADERS.Flowchart,
      defaultHeader: "flowchart TD",
    },
  );
}
