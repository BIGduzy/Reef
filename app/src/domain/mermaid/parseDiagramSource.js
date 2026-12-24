import { flowchartNodeRole } from "../flowchart/nodeTypes";
import { nodeTypeOfShape } from "./mermaidShapes";
import { decodeEntities, frontMatterTitle } from "./entities";
import { extractClassModel } from "./parseClassDiagram";
import { extractMindmapModel } from "./parseMindmap";
import { extractStateModel } from "./parseStateDiagram";

// Diagram type of each Mermaid diagram id.
const TYPE_LABELS = {
  "flowchart-v2": "Flowchart",
  classDiagram: "Class",
  mindmap: "Mindmap",
  stateDiagram: "State diagram",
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
  if (edge.arrowTypeEnd === "none") return "open";
  if (edge.thickness === "thick") return "thick";
  if (edge.pattern === "dotted" || edge.pattern === "dashed") return "dotted";
  return "arrow";
}

/**
 * Graph edge with its relation marker at the target
 *
 * Mermaid keeps the marker on the side it was written on, so an edge with the marker only at its
 * start gets its source and target swapped.
 *
 * @param {Object} rawEdge Edge as Mermaid returns it
 * @param {string} relation Relation of the edge
 * @returns {Object}
 */
function toGraphEdge(rawEdge, relation) {
  const label = plainLabel(rawEdge.label) || null;
  if (rawEdge.arrowTypeEnd !== "none" || rawEdge.arrowTypeStart === "none") {
    return {
      id: rawEdge.id,
      source: rawEdge.start,
      target: rawEdge.end,
      relation,
      label,
    };
  }
  return {
    id: rawEdge.id,
    source: rawEdge.end,
    target: rawEdge.start,
    relation,
    label,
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
 * Style of a node from its class and its own style statement (if any)
 *
 * The node's own style statement comes last so it overrides the class.
 *
 * @param {Object} node Node as Mermaid returns it
 * @returns {Object|null}
 */
function parseNodeStyle(node) {
  return declarationsToStyle([
    ...(node.cssCompiledStyles ?? []),
    ...(node.cssStyles ?? []),
  ]);
}

/**
 * Every class definition of a diagram, including ones no node uses
 *
 * Mermaid only resolves a class onto the nodes that use it, so unused classes are read from the
 * db directly. Diagram types without class definitions get an empty list.
 *
 * @param {Object} db Mermaid diagram db
 * @returns {Array<{name: string, style: Object|null}>}
 */
function extractClassDefs(db) {
  if (typeof db.getClasses !== "function") return [];
  return [...db.getClasses()].map(([name, flowClass]) => ({
    name,
    style: declarationsToStyle(flowClass.styles ?? []),
  }));
}

/**
 * Class of a node (if any)
 *
 * Mermaid lists its built-in "default" class with the node's own classes, so it's skipped.
 *
 * @param {Object} node Node as Mermaid returns it
 * @returns {string|null}
 */
function className(node) {
  return (
    (node.cssClasses ?? "")
      .split(" ")
      .find((name) => name && name !== "default") ?? null
  );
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
 * one it is drawn with, its class's and its own, and its own style is kept apart too.
 *
 * @param {Object} db Mermaid diagram db
 * @returns {Object}
 */
function extractFlowchartModel(db) {
  const { nodes, edges } = db.getData();
  const graphEdges = edges.map((edge) =>
    toGraphEdge(edge, flowchartRelation(edge)),
  );

  return {
    nodes: nodes
      .filter((node) => !node.isGroup)
      .map((node) => {
        const type = nodeTypeOfShape(node.shape);
        return {
          id: node.id,
          label: plainLabel(node.label) ?? node.id,
          type,
          role: flowchartNodeRole(node.id, type, graphEdges),
          style: parseNodeStyle(node),
          ownStyle: declarationsToStyle(node.cssStyles ?? []),
          className: className(node),
          parent: node.parentId ?? null,
        };
      }),
    // Mermaid lists subgraphs from the last one declared to the first.
    subgraphs: nodes
      .filter((node) => node.isGroup)
      .toReversed()
      .map((group) => ({
        id: group.id,
        label: plainLabel(group.label) ?? group.id,
        parent: group.parentId ?? null,
        direction: group.dir ?? null,
        style: declarationsToStyle(group.cssStyles ?? []),
        className: className(group),
      })),
    edges: graphEdges,
    classDefs: extractClassDefs(db),
  };
}

// Graph model extractors by Mermaid diagram id. Other diagram types are still validated and get a
// diagram type, but no graph model.
const graphExtractors = {
  "flowchart-v2": extractFlowchartModel,
  classDiagram: extractClassModel,
  mindmap: extractMindmapModel,
  stateDiagram: extractStateModel,
};

/**
 * Mermaid error message without the parts that only mean something to Mermaid's parser
 *
 * Drops the diagram text Mermaid appends to an unknown diagram type error, and the grammar's
 * terminal names it appends to a syntax error. What's left still names the line and shows where
 * parsing stopped.
 *
 * @param {string} message Error message from Mermaid
 * @returns {string}
 */
function cleanErrorMessage(message) {
  const textDumpIndex = message.indexOf(" for text:");
  if (textDumpIndex !== -1) return message.slice(0, textDumpIndex);

  const expectingIndex = message.indexOf("\nExpecting ");
  if (expectingIndex !== -1) return message.slice(0, expectingIndex);

  return message;
}

/**
 * Parses Mermaid source text into its diagram type and graph model
 *
 * Only flowcharts, class diagrams, mindmaps and state diagrams get a graph model, other diagram types are still validated.
 * Source that fails to parse gets an error and no diagram type or graph model. Source without text
 * parses as a diagram without a diagram type.
 *
 * @param {string} source Mermaid source text
 * @param {Object} mermaid Loaded Mermaid instance
 * @returns {Promise<{type: string|null, graphModel: Object|null, error: string|null}>}
 */
export async function parseDiagramSource(source, mermaid) {
  // A diagram without text has no diagram type yet.
  if (!source.trim()) return { type: null, graphModel: null, error: null };
  let diagram;
  try {
    // Mermaid's internal API is undocumented and can change between versions, but
    // @mermaid-js/parser can't parse flowcharts, sequence diagrams or class diagrams.
    diagram = await mermaid.mermaidAPI.getDiagramFromText(source);
  } catch (error) {
    return {
      type: null,
      graphModel: null,
      error: cleanErrorMessage(error.message ?? String(error)),
    };
  }

  const type = TYPE_LABELS[diagram.type] ?? diagram.type;
  const extract = graphExtractors[diagram.type];
  if (!extract) return { type, graphModel: null, error: null };
  // Mermaid only reads the configuration in the front matter when it parses the whole text.
  const hasFrontMatter = /^\s*---/.test(source) && mermaid.parse;
  const config = hasFrontMatter
    ? ((await mermaid.parse(source))?.config ?? {})
    : {};
  const graphModel = extract(diagram.db, { source, config });
  const title = frontMatterTitle(source);
  return {
    type,
    graphModel: title ? { ...graphModel, title } : graphModel,
    error: null,
  };
}
