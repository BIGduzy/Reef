import { DagreAdapter } from "./DagreAdapter";
import { TalaAdapter } from "./TalaAdapter";
import { RadialLayout, TidyTreeLayout } from "./treeLayouts";

export { layOut, layoutFields } from "./layoutGraph";
export { isBorderCrossed } from "./subgraphContent";

// Layout engines that lay out any graph, whatever the diagram is, with the same
// layout(graph, programs) method. It takes the graph layOut prepares and gives a positioned model or
// a promise of one. An engine that runs outside the browser runs with programs.run. Its name and
// label name it in the code and in the app, and previewsMoves says whether it is fast enough to lay
// out every place a dragged node can go.
const engines = [DagreAdapter, TalaAdapter];

// Layout engines that only lay out a tree. A graph names one of them as its layoutStyle when it is a
// tree, and is laid out with that one until the user picks another.
const treeEngines = [RadialLayout, TidyTreeLayout];

/**
 * Names of the layout engines used until the user picks others
 *
 * `plain` is the one for a graph without a layoutStyle. `styled` is the one for a graph with one, or
 * null to use the one the graph names.
 */
export const DEFAULT_ENGINES = { plain: DagreAdapter.name, styled: null };

/**
 * Layout engines a user can pick for a graph
 *
 * @param {Object|null} graphModel Graph model (if any)
 * @returns {Object[]}
 */
export function layoutEnginesOf(graphModel) {
  return graphModel?.layoutStyle ? [...treeEngines, ...engines] : engines;
}

/**
 * Name of the layout engine the user prefers for a graph
 *
 * @param {Object|null} graphModel Graph model (if any)
 * @param {{plain: string, styled: string|null}} preferred Preferred engines, see DEFAULT_ENGINES
 * @returns {string}
 */
export function engineNameFor(graphModel, preferred) {
  const style = graphModel?.layoutStyle;
  return style ? (preferred.styled ?? style) : preferred.plain;
}

/**
 * Layout engine for a graph
 *
 * @param {Object|null} graphModel Graph model (if any)
 * @param {{plain: string, styled: string|null}} preferred Preferred engines, see DEFAULT_ENGINES
 * @returns {Object|null} The preferred engine, or null if it can't lay out the graph
 */
export function layoutEngineFor(graphModel, preferred) {
  const name = engineNameFor(graphModel, preferred);
  return layoutEnginesOf(graphModel).find((e) => e.name === name) ?? null;
}

/**
 * Preferred layout engines after the user picks one for a graph
 *
 * A graph with a layoutStyle has a pick of its own, so picking an engine for a mindmap leaves the
 * other diagrams as they are. Picking the engine the graph names follows each graph's own again.
 *
 * @param {{plain: string, styled: string|null}} preferred Preferred engines so far
 * @param {Object|null} graphModel Graph model (if any) the engine is picked for
 * @param {string} name Name of the picked engine
 * @returns {{plain: string, styled: string|null}}
 */
export function withPickedEngine(preferred, graphModel, name) {
  const style = graphModel?.layoutStyle;
  if (!style) return { ...preferred, plain: name };
  return { ...preferred, styled: name === style ? null : name };
}
