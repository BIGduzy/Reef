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

function quoteIfNeeded(label) {
  return NEEDS_QUOTING.test(label)
    ? `"${label.replace(/"/g, "#quot;")}"`
    : label;
}

function serializeNode(node) {
  const [open, close] =
    SHAPE_BRACKETS[node.shape] ?? SHAPE_BRACKETS[NODE_TYPES.Process];
  const classSuffix = node.className ? `:::${node.className}` : "";
  return `    ${node.id}${open}${quoteIfNeeded(node.label)}${close}${classSuffix}`;
}

function serializeEdge(edge) {
  const arrow = RELATION_ARROWS[edge.relation] ?? RELATION_ARROWS.arrow;
  const label = edge.label ? `|${quoteIfNeeded(edge.label)}|` : "";
  return `    ${edge.source} ${arrow}${label} ${edge.target}`;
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
 * Writes class definitions, then nodes, then edges, with a blank line between sections and
 * empty sections left out.
 *
 * @param {Object} graphModel Graph model of the flowchart
 * @returns {string}
 */
export function serializeFlowchart(graphModel) {
  const sections = [
    serializeClassDefs(graphModel.classDefs ?? []),
    graphModel.nodes.map(serializeNode),
    graphModel.edges.map(serializeEdge),
  ].filter((lines) => lines.length > 0);

  const body = sections.map((lines) => lines.join("\n") + "\n").join("\n");
  return `flowchart TD\n${body}`;
}
