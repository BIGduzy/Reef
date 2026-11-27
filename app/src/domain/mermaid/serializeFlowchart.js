import { keptSource } from "./keptSource";
import { bracketsOfNodeType } from "./mermaidShapes";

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
 * Mermaid refuses empty brackets, so an empty label is written as a quoted space, which Mermaid
 * reads back as an empty label.
 *
 * @param {string} label Label to write
 * @returns {string}
 */
function labelText(label) {
  if (label.trim() === "") return '" "';
  const text = label.replace(/\n/g, "<br/>");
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
 * Serializes a flowchart graph model to Mermaid source text
 *
 * Writes class definitions, then nodes and subgraphs, then edges, with a blank line between
 * sections and empty sections left out. Newlines in labels are written as line breaks.
 *
 * With the text the diagram had before, what its graph model doesn't hold is kept: the front matter
 * and anything else above the header, the header itself, and every comment. A comment is written
 * above the node, relation, subgraph or class it was above, and a comment whose item is gone, or
 * that came after the last statement, at the end.
 *
 * @param {Object} graphModel Graph model of the flowchart
 * @param {string} [previousSource] Text the diagram had before (if any)
 * @returns {string}
 */
export function serializeFlowchart(graphModel, previousSource = "") {
  const kept = keptSource(previousSource);
  const commentsByKey = new Map();
  for (const { lines, key } of kept.comments) {
    commentsByKey.set(key, [...(commentsByKey.get(key) ?? []), ...lines]);
  }
  const withComments = ({ text, key }) => {
    const comments = commentsByKey.get(key) ?? [];
    commentsByKey.delete(key);
    return [...comments, text];
  };

  const sections = [
    serializeClassDefs(graphModel.classDefs ?? []),
    serializeContent(graphModel, null, "    "),
    graphModel.edges.map(serializeEdge),
  ]
    .filter((lines) => lines.length > 0)
    .map((lines) => lines.flatMap(withComments));

  const body = sections.map((lines) => lines.join("\n") + "\n").join("\n");
  const leftOver = [...commentsByKey.values()].flat();
  const end = [...leftOver, ...kept.after];
  return [
    ...kept.before,
    kept.header ?? "flowchart TD",
    body + end.map((line) => `${line}\n`).join(""),
  ].join("\n");
}
