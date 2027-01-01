import { engineNameFor, layoutEngineFor } from "../domain/layout";
import { useConfigStore } from "../stores/configStore";
import { useDiagramStore } from "../stores/diagramStore";
import { applySource } from "./applySource";
import { unfinishedEdit } from "./latestRun";

/**
 * Whether a layout was made by another engine than the preferred one
 *
 * @param {Object|null} graph Graph model (if any)
 * @param {Object|null} positioned Positioned model (if any)
 * @param {{plain: string, styled: string|null}} preferred Preferred engines, see DEFAULT_ENGINES
 * @returns {boolean}
 */
function isOutdated(graph, positioned, preferred) {
  const engine = layoutEngineFor(graph, preferred);
  return !!positioned && !!engine && positioned.engine !== engine.name;
}

/**
 * Keeps the diagram that is shown laid out with the layout engine the user prefers
 *
 * When the user picks another engine or opens a diagram that was laid out with another one, the
 * diagram's latest text is applied again. A layout that fails isn't tried again until something
 * about the diagram changes. An edit that is still being laid out is left to finish first.
 *
 * @param {Object} [options]
 * @param {(source: string) => Promise<Object>} [options.parse] Parses source text, Mermaid's
 * parser by default
 * @returns {() => void} Stops keeping the layout up to date
 */
export function startLayoutSync({ parse } = {}) {
  // What each diagram was last laid out again for.
  const tried = new Map();

  const sync = () => {
    const { activeTab, diagrams } = useDiagramStore.getState();
    const { layoutEngines } = useConfigStore.getState();
    const diagram = diagrams[activeTab];
    if (!diagram || unfinishedEdit(activeTab)) return;

    // The changes of a review have a layout of their own, once they are up to date.
    const diff = diagram.review?.diff;
    const layouts = [
      diagram.positioned,
      diff?.inputs.graph === diagram.graph ? diff?.positioned : null,
    ];
    if (!layouts.some((l) => isOutdated(diagram.graph, l, layoutEngines)))
      return;

    const engine = engineNameFor(diagram.graph, layoutEngines);
    const reason = [diagram.text, engine, ...layouts];
    const last = tried.get(activeTab);
    if (last && reason.every((part, i) => part === last[i])) return;
    tried.set(activeTab, reason);
    applySource(activeTab, diagram.text, { parse });
  };

  const stops = [
    useDiagramStore.subscribe(sync),
    useConfigStore.subscribe(sync),
  ];
  sync();
  return () => stops.forEach((stop) => stop());
}
