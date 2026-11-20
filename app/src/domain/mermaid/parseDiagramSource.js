// Diagram type of each Mermaid diagram id.
const TYPE_LABELS = {
  "flowchart-v2": "Flowchart",
  classDiagram: "Class",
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
 * Relation of a class diagram edge
 *
 * Inheritance and realization have the same Mermaid arrow type and differ only by line pattern.
 *
 * @param {string} arrowType Mermaid arrow type of the edge
 * @param {string} pattern Line pattern of the edge
 * @returns {string}
 */
function classRelation(arrowType, pattern) {
  if (arrowType === "aggregation") return "aggregation";
  if (arrowType === "composition") return "composition";
  if (arrowType === "extension")
    return pattern === "dashed" ? "realization" : "inheritance";
  if (arrowType === "arrow_point")
    return pattern === "dashed" || pattern === "dotted"
      ? "dependency"
      : "association";
  return pattern === "dashed" || pattern === "dotted" ? "dashedLink" : "link";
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
 * Role of a flowchart node (Start, Process, Decision or End)
 *
 * Start and End share the stadium shape. A stadium with an incoming edge is an End, any other
 * stadium is a Start.
 *
 * @param {string} nodeId Id of the node
 * @param {string} shape Mermaid shape of the node
 * @param {Object[]} graphEdges Edges of the graph model
 * @returns {string}
 */
function flowchartNodeRole(nodeId, shape, graphEdges) {
  if (shape === "diamond") return "Decision";
  if (shape !== "stadium") return "Process";
  const hasIncoming = graphEdges.some((e) => e.target === nodeId);
  return hasIncoming ? "End" : "Start";
}

/**
 * Label text with Mermaid's line breaks as newlines
 *
 * @param {string} [label] Label as Mermaid returns it (if any)
 * @returns {string|undefined}
 */
function plainLabel(label) {
  return label?.replace(/<br\s*\/?>/gi, "\n");
}

/**
 * Graph model of a flowchart or class diagram
 *
 * Subgraphs are listed apart from the nodes. Each node and subgraph knows the subgraph it is in
 * (if any).
 *
 * @param {string} mermaidType Mermaid diagram id
 * @param {Object} db Mermaid diagram db
 * @returns {Object}
 */
function extractGraphModel(mermaidType, db) {
  const { nodes, edges } = db.getData();
  const isFlowchart = mermaidType === "flowchart-v2";

  const graphEdges = edges.map((edge) => {
    const relation = isFlowchart
      ? flowchartRelation(edge)
      : classRelation(
          edge.arrowTypeStart !== "none"
            ? edge.arrowTypeStart
            : edge.arrowTypeEnd,
          edge.pattern,
        );
    return toGraphEdge(edge, relation);
  });

  return {
    nodes: nodes
      .filter((node) => !node.isGroup)
      .map((node) => ({
        id: node.id,
        label: plainLabel(node.label) ?? node.id,
        shape: node.shape,
        role: isFlowchart
          ? flowchartNodeRole(node.id, node.shape, graphEdges)
          : null,
        style: parseNodeStyle(node),
        className: className(node),
        parent: node.parentId ?? null,
      })),
    subgraphs: nodes
      .filter((node) => node.isGroup)
      .map((group) => ({
        id: group.id,
        label: plainLabel(group.label) ?? group.id,
        parent: group.parentId ?? null,
      })),
    edges: graphEdges,
    classDefs: isFlowchart ? extractClassDefs(db) : [],
  };
}

// Graph model extractors by Mermaid diagram id. Other diagram types are still validated and get a
// diagram type, but no graph model.
const graphExtractors = {
  "flowchart-v2": (db) => extractGraphModel("flowchart-v2", db),
  classDiagram: (db) => extractGraphModel("classDiagram", db),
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
 * Only flowcharts and class diagrams get a graph model, other diagram types are still validated.
 * Source that fails to parse gets an error and no diagram type or graph model.
 *
 * @param {string} source Mermaid source text
 * @param {Object} mermaid Loaded Mermaid instance
 * @returns {Promise<{type: string|null, graphModel: Object|null, error: string|null}>}
 */
export async function parseDiagramSource(source, mermaid) {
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
  const graphModel = graphExtractors[diagram.type]?.(diagram.db) ?? null;

  return { type, graphModel, error: null };
}
