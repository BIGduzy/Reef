import { flowchartNodeRole } from "../flowchart/nodeTypes";
import { nodeTypeOfShape } from "./mermaidShapes";
import { decodeEntities, frontMatterTitle } from "./entities";
import { extractC4Model } from "./parseC4";
import { extractClassModel } from "./parseClassDiagram";
import { extractMindmapModel } from "./parseMindmap";
import { sourceLocations } from "./sourceLocations";
import { extractStateModel } from "./parseStateDiagram";

// Diagram type of each Mermaid diagram id.
const TYPE_LABELS = {
  "flowchart-v2": "Flowchart",
  class: "Class",
  classDiagram: "Class",
  mindmap: "Mindmap",
  stateDiagram: "State diagram",
  c4: "C4",
  sequence: "Sequence",
  pie: "Pie",
};

/**
 * Relation of a flowchart edge
 *
 * @param {Object} edge Edge as Mermaid returns it
 * @returns {string}
 */
function flowchartRelation(edge) {
  if (edge.type === "arrow_open" || edge.stroke === "invisible") return "open";
  if (edge.stroke === "thick") return "thick";
  if (edge.stroke === "dotted") return "dotted";
  return "arrow";
}

/**
 * Graph edge of a flowchart edge
 *
 * @param {Object} edge Edge as Mermaid returns it
 * @returns {Object}
 */
function toGraphEdge(edge) {
  return {
    id: edge.id,
    source: edge.start,
    target: edge.end,
    relation: flowchartRelation(edge),
    label: plainLabel(edge.text) || null,
  };
}

/**
 * Style object from Mermaid style declarations
 *
 * @param {string[]} declarations Declarations of a property and its value, like `fill:#fff`
 * @returns {Object|null} Value of each property, or null without declarations
 */
function declarationsToStyle(declarations) {
  if (declarations.length === 0) return null;
  return Object.fromEntries(
    declarations.map((d) => d.split(":").map((s) => s.trim())),
  );
}

/**
 * Class of a node or subgraph (if any)
 *
 * Mermaid's built-in "default" class applies to every node, so it's skipped.
 *
 * @param {string[]} classes Classes Mermaid lists for it
 * @returns {string|null}
 */
function classNameOf(classes) {
  return classes.find((name) => name !== "default") ?? null;
}

/**
 * Label text with Mermaid's line breaks as newlines and its entities as the characters they stand for
 *
 * @param {string} [label] Label as Mermaid returns it (if any)
 * @returns {string|undefined}
 */
function plainLabel(label) {
  return label === undefined
    ? undefined
    : decodeEntities(label.replace(/<br\s*\/?>/gi, "\n"));
}

/**
 * Graph model of a flowchart
 *
 * Subgraphs are listed apart from the nodes. Each node and subgraph knows the subgraph it is in
 * (if any). A subgraph keeps its direction, its own style and its class. A node's style is the
 * one it is drawn with, its class's and its own, and its own style is kept apart too. Class
 * definitions no node uses are kept as well.
 *
 * @param {Object} model Mermaid's model of the flowchart
 * @returns {Object}
 */
function extractFlowchartModel(model) {
  const graphEdges = model.edges.map(toGraphEdge);
  const subgraphIds = new Set(model.subgraphs.map((s) => s.id));
  // Mermaid lists a subgraph with a style of its own among the vertices too.
  const vertexById = new Map(model.vertices.map((v) => [v.id, v]));
  const parentOf = new Map(
    model.subgraphs.flatMap((s) => s.nodes.map((id) => [id, s.id])),
  );
  const stylesByClass = new Map(model.classes.map((c) => [c.id, c.styles]));

  return {
    direction: model.direction,
    nodes: model.vertices
      .filter((vertex) => !subgraphIds.has(vertex.id))
      .map((vertex) => {
        const type = nodeTypeOfShape(vertex.type ?? "square");
        return {
          id: vertex.id,
          label: plainLabel(vertex.text) ?? vertex.id,
          type,
          role: flowchartNodeRole(vertex.id, type, graphEdges),
          // The node's own style comes last so it overrides its classes.
          style: declarationsToStyle([
            ...["default", ...vertex.classes].flatMap(
              (name) => stylesByClass.get(name) ?? [],
            ),
            ...vertex.styles,
          ]),
          ownStyle: declarationsToStyle(vertex.styles),
          className: classNameOf(vertex.classes),
          parent: parentOf.get(vertex.id) ?? null,
        };
      }),
    subgraphs: model.subgraphs.map((subgraph) => ({
      id: subgraph.id,
      label: plainLabel(subgraph.title) ?? subgraph.id,
      parent: parentOf.get(subgraph.id) ?? null,
      direction: subgraph.dir ?? null,
      style: declarationsToStyle(vertexById.get(subgraph.id)?.styles ?? []),
      className: classNameOf([
        ...(vertexById.get(subgraph.id)?.classes ?? []),
        ...subgraph.classes,
      ]),
    })),
    edges: graphEdges,
    classDefs: model.classes.map(({ id, styles }) => ({
      name: id,
      style: declarationsToStyle(styles),
    })),
  };
}

// Graph model extractors by Mermaid diagram id. Other diagram types are still validated and get a
// diagram type, but no graph model.
const graphExtractors = {
  "flowchart-v2": extractFlowchartModel,
  classDiagram: extractClassModel,
  mindmap: extractMindmapModel,
  stateDiagram: extractStateModel,
  c4: extractC4Model,
};

/**
 * Mermaid error message without the parts that repeat the text or what the message says already
 *
 * Drops the diagram text Mermaid appends to an unknown diagram type error, and the list of what
 * could have followed it appends to a syntax error. What's left still names the line and shows
 * where parsing stopped.
 *
 * @param {string} message Error message from Mermaid
 * @returns {string}
 */
function cleanErrorMessage(message) {
  const textDumpIndex = message.indexOf(" for text:");
  if (textDumpIndex !== -1) return message.slice(0, textDumpIndex);

  const expectedIndex = message.indexOf("\nExpected: ");
  if (expectedIndex !== -1) return message.slice(0, expectedIndex);

  return message;
}

/**
 * Parses Mermaid source text into its diagram type and graph model
 *
 * Only flowcharts, class diagrams, mindmaps, state diagrams and C4 diagrams get a graph model, other
 * diagram types are still validated. A title in the text itself goes before one in the front matter.
 * Source that fails to parse gets an error and no diagram type or graph model. Source without text
 * parses as a diagram without a diagram type.
 *
 * @param {string} source Mermaid source text
 * @param {Object} mermaid Loaded Mermaid instance
 * @returns {Promise<{type: string|null, graphModel: Object|null, locations?: Map, error: string|null}>}
 */
export async function parseDiagramSource(source, mermaid) {
  // A diagram without text has no diagram type yet.
  if (!source.trim()) return { type: null, graphModel: null, error: null };
  let prepared;
  try {
    prepared = await mermaid.prepare(source);
  } catch (error) {
    return {
      type: null,
      graphModel: null,
      error: cleanErrorMessage(error.message ?? String(error)),
    };
  }

  const type = TYPE_LABELS[prepared.diagramType] ?? prepared.diagramType;
  const extract = graphExtractors[prepared.diagramType];
  if (!extract) return { type, graphModel: null, error: null };
  // What Mermaid prepares has its whole configuration, and what it parses only that of the text.
  const hasFrontMatter = /^\s*---/.test(source);
  const config = hasFrontMatter
    ? ((await mermaid.parse(source))?.config ?? {})
    : {};
  const graphModel = extract(prepared.parse.model, {
    source,
    config,
    ast: prepared.parse.ast,
  });
  const title = frontMatterTitle(source);
  return {
    type,
    graphModel: title ? { title, ...graphModel } : graphModel,
    ...(prepared.parse.ast && {
      locations: sourceLocations(source, prepared.parse, graphModel),
    }),
    error: null,
  };
}
