import { DagreAdapter } from "./DagreAdapter";

// Layout engines by diagram type and engine name. Every engine lays out a graph model with the
// same layout(graphModel, sizes) method.
const layoutEngines = {
  Flowchart: { dagre: DagreAdapter },
  Class: { dagre: DagreAdapter },
};

/**
 * Layout engines for a diagram type, by engine name
 *
 * @param {string} type Diagram type
 * @returns {Object|null} Layout engines, or null if the diagram type isn't laid out
 */
export function layoutEnginesFor(type) {
  return layoutEngines[type] ?? null;
}

/**
 * Layout engine for a diagram type
 *
 * @param {string} type Diagram type
 * @param {string} preferredEngine Name of the layout engine
 * @returns {Object|null} Layout engine, or null if the diagram type has no engine by that name
 */
export function layoutEngineFor(type, preferredEngine) {
  return layoutEnginesFor(type)?.[preferredEngine] ?? null;
}
