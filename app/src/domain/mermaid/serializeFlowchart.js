import { NODE_TYPES } from "../flowchart/nodeTypes";

// Mermaid brackets around the label of each node shape.
const SHAPE_BRACKETS = {
  [NODE_TYPES.Process]: ["[", "]"],
  [NODE_TYPES.Decision]: ["{", "}"],
  [NODE_TYPES.Terminator]: ["([", "])"],
};

// Mermaid arrow of each flowchart relation.
const RELATION_ARROWS = {
  arrow: "-->",
  open: "---",
  dotted: "-.->",
  thick: "==>",
};

// Characters Mermaid reads as syntax in an unquoted label. Labels with any of them are quoted.
const NEEDS_QUOTING = /["[\]{}|]/;

/**
 * Label as Mermaid text, with newlines as line breaks and quoted when needed
 *
 * @param {string} label Label to write
 * @returns {string}
 */
function labelText(label) {
  const text = label.replace(/\n/g, "<br/>");
  return NEEDS_QUOTING.test(text) ? `"${text.replace(/"/g, "#quot;")}"` : text;
}

function serializeNode(node, indent) {
  const [open, close] =
    SHAPE_BRACKETS[node.shape] ?? SHAPE_BRACKETS[NODE_TYPES.Process];
  const classSuffix = node.className ? `:::${node.className}` : "";
  return `${indent}${node.id}${open}${labelText(node.label)}${close}${classSuffix}`;
}

function serializeEdge(edge) {
  const arrow = RELATION_ARROWS[edge.relation] ?? RELATION_ARROWS.arrow;
  const label = edge.label ? `|${labelText(edge.label)}|` : "";
  return `    ${edge.source} ${arrow}${label} ${edge.target}`;
}

/**
 * Lines for the nodes and subgraphs in a subgraph, or at the top when parent is null
 *
 * Nodes come first, then each subgraph with its own content indented below it.
 *
 * @param {Object} graphModel Graph model of the flowchart
 * @param {string|null} parent Subgraph to write the content of, or null for the top
 * @param {string} indent Indentation of the lines
 * @returns {string[]}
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
        `${indent}subgraph ${subgraph.id}${title}`,
        ...serializeContent(graphModel, subgraph.id, `${indent}    `),
        `${indent}end`,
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
    return `    classDef ${name} ${decl}`;
  });
}

/**
 * Serializes a flowchart graph model to Mermaid source text
 *
 * Writes class definitions, then nodes and subgraphs, then edges, with a blank line between
 * sections and empty sections left out. Newlines in labels are written as line breaks.
 *
 * @param {Object} graphModel Graph model of the flowchart
 * @returns {string}
 */
export function serializeFlowchart(graphModel) {
  const sections = [
    serializeClassDefs(graphModel.classDefs ?? []),
    serializeContent(graphModel, null, "    "),
    graphModel.edges.map(serializeEdge),
  ].filter((lines) => lines.length > 0);

  const body = sections.map((lines) => lines.join("\n") + "\n").join("\n");
  return `flowchart TD\n${body}`;
}
