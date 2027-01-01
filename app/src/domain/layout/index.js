import { DagreAdapter } from "./DagreAdapter";
import { MindmapLayout } from "./MindmapLayout";

export { isBorderCrossed } from "./subgraphContent";

// Layout engines by diagram type and engine name. Every engine lays out a graph model with the
// same layout(graphModel, sizes) method. A diagram type with one engine of its own is always laid
// out with it.
const layoutEngines = {
  Flowchart: { dagre: DagreAdapter },
  Class: { dagre: DagreAdapter },
  Mindmap: { mindmap: MindmapLayout },
  "State diagram": { dagre: DagreAdapter },
  C4: { dagre: DagreAdapter },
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
 * @returns {Object|null} Layout engine, the diagram type's only engine when it has one, or null if
 * the diagram type has no engine by that name
 */
export function layoutEngineFor(type, preferredEngine) {
  const engines = layoutEnginesFor(type);
  if (!engines) return null;
  const all = Object.values(engines);
  return engines[preferredEngine] ?? (all.length === 1 ? all[0] : null);
}
