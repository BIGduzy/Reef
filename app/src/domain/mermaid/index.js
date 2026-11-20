import { parseDiagramSource } from "./parseDiagramSource";
import { serializeFlowchart } from "./serializeFlowchart";

export { loadMermaid } from "./mermaidRuntime";

const SERIALIZERS = { Flowchart: serializeFlowchart };

/**
 * Parses Mermaid source text
 *
 * Validates the source and reads its diagram type and, for flowcharts and class diagrams, its
 * graph model.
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
 * Throws for diagram types without a serializer.
 *
 * @param {string} type Diagram type
 * @param {Object} graphModel Graph model to serialize
 * @returns {string}
 */
export function serialize(type, graphModel) {
  const serializer = SERIALIZERS[type];
  if (!serializer) throw new Error(`No serializer for ${type} diagrams`);
  return serializer(graphModel);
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
