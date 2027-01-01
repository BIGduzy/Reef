import { DagreAdapter } from "./DagreAdapter";
import { MindmapLayout } from "./MindmapLayout";
import { TalaAdapter } from "./TalaAdapter";

export { layOut, layoutFields } from "./layoutGraph";
export { isBorderCrossed } from "./subgraphContent";

/**
 * Name of the layout engine used until the user picks another one
 */
export const DEFAULT_ENGINE = DagreAdapter.name;

// Layout engines a user can pick, by name. Each lays out any graph, whatever the diagram is, with
// the same layout(graph, programs) method. It takes the graph layOut prepares and gives a positioned
// model or a promise of one. An engine that runs outside the browser runs with programs.run. Its name
// and label name it in the code and in the app, and previewsMoves says whether it is fast enough to
// lay out every place a dragged node can go.
const layoutEngines = {
  [DagreAdapter.name]: DagreAdapter,
  [TalaAdapter.name]: TalaAdapter,
};

// Layout engines that make an arrangement a graph asks for with its layoutStyle.
const styledLayouts = {
  radial: MindmapLayout,
  "tidy-tree": MindmapLayout,
};

/**
 * Layout engine that makes the arrangement a graph asks for, so there is none to pick
 *
 * @param {Object|null} graphModel Graph model (if any)
 * @returns {Object|null} Layout engine, or null when any engine will do
 */
export function ownLayoutOf(graphModel) {
  return styledLayouts[graphModel?.layoutStyle] ?? null;
}

/**
 * Layout engine for a graph
 *
 * @param {Object|null} graphModel Graph model (if any)
 * @param {string} preferredEngine Name of the layout engine the user prefers
 * @returns {Object|null} The engine the graph asks for (if any) or else the preferred one, or null if
 * there is no engine by that name
 */
export function layoutEngineFor(graphModel, preferredEngine) {
  return ownLayoutOf(graphModel) ?? layoutEngines[preferredEngine] ?? null;
}
