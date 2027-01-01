import { DagreAdapter } from "./DagreAdapter";
import { MindmapLayout } from "./MindmapLayout";
import { TalaAdapter } from "./TalaAdapter";

export { isBorderCrossed } from "./subgraphContent";

/**
 * Name of the layout engine used until the user picks another one
 */
export const DEFAULT_ENGINE = DagreAdapter.name;

// Layout engines by diagram type and engine name. Every engine has the same layout(graphModel,
// sizes, programs) method, which gives a positioned model or a promise of one, so nothing else
// depends on which engine ran. An engine that runs outside the browser runs with programs.run. Its
// name and label name it in the code and in the app, and previewsMoves says whether it is fast
// enough to lay out every place a dragged node can go. A diagram type with one engine of its own
// is always laid out with it.
const layoutEngines = {
  Flowchart: { dagre: DagreAdapter, tala: TalaAdapter },
  Class: { dagre: DagreAdapter, tala: TalaAdapter },
  Mindmap: { mindmap: MindmapLayout },
  "State diagram": { dagre: DagreAdapter, tala: TalaAdapter },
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
