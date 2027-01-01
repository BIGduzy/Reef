import { parseDiagramSource } from "./parseDiagramSource";
import { serializeC4 } from "./serializeC4";
import { serializeClassDiagram } from "./serializeClassDiagram";
import { serializeFlowchart } from "./serializeFlowchart";
import { serializeMindmap } from "./serializeMindmap";
import { serializeStateDiagram } from "./serializeStateDiagram";

export { loadMermaid } from "./mermaidRuntime";

const SERIALIZERS = {
  Flowchart: serializeFlowchart,
  Class: serializeClassDiagram,
  Mindmap: serializeMindmap,
  "State diagram": serializeStateDiagram,
  C4: serializeC4,
};

/**
 * Parses Mermaid source text
 *
 * Validates the source and reads its diagram type and, for flowcharts, class diagrams, mindmaps,
 * state diagrams and C4 diagrams, its graph model.
 *
 * @param {string} source Mermaid source text
 * @param {Object} mermaid Loaded Mermaid instance
 * @returns {Promise<{type: string|null, graphModel: Object|null, error: string|null}>}
 */
export function parse(source, mermaid) {
  return parseDiagramSource(source, mermaid);
}

/**
 * Whether graph models of a diagram type can be written back as Mermaid source text
 *
 * @param {string} type Diagram type
 * @returns {boolean}
 */
export function canSerialize(type) {
  return type in SERIALIZERS;
}

/**
 * Serializes a graph model to Mermaid source text
 *
 * Throws for diagram types without a serializer. Comments and the other parts of the previous text
 * the graph model doesn't hold are kept.
 *
 * @param {string} type Diagram type
 * @param {Object} graphModel Graph model to serialize
 * @param {string} [previousSource] Text the diagram had before (if any), whose comments, front
 * matter and header are kept
 * @returns {string}
 */
export function serialize(type, graphModel, previousSource) {
  const serializer = SERIALIZERS[type];
  if (!serializer) throw new Error(`No serializer for ${type} diagrams`);
  return serializer(graphModel, previousSource);
}

/**
 * Renders Mermaid source text to an SVG with Mermaid
 *
 * @param {string} id Id that is unique to this render
 * @param {string} source Mermaid source text
 * @param {Object} mermaid Loaded Mermaid instance
 * @returns {Promise<string>} SVG markup
 */
export async function render(id, source, mermaid) {
  const { svg } = await mermaid.render(id, source);
  return svg;
}
