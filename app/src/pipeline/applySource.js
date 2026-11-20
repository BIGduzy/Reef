import { useConfigStore } from "../stores/configStore";
import { useDiagramStore } from "../stores/diagramStore";
import { commitOutcome } from "./commitOutcome";
import { defaultParse, editSource } from "./editSource";
import { startRun } from "./latestRun";
import { runPipeline } from "./runPipeline";

/**
 * Parses and lays out source text for a tab and commits the outcome
 *
 * The text becomes the tab's latest text at once. The outcome is written to the store in one go,
 * and dropped when a newer run has started for the same tab.
 *
 * @param {string} tab Tab the text is for
 * @param {string} source Source text to apply
 * @param {Object} [options]
 * @param {(source: string) => Promise<Object>} [options.parse] Parses source text, Mermaid's parser by default
 * @param {string} [options.type] Diagram type to lay the text out as (if any), instead of the one it parses as
 * @returns {Promise<void>}
 */
export async function applySource(
  tab,
  source,
  { parse = defaultParse, type } = {},
) {
  const isLatest = startRun(tab);
  useDiagramStore.getState().setText(tab, source);
  const preferredEngine = useConfigStore.getState().layoutEngine;
  const outcome = await runPipeline(editSource, {
    source,
    preferredEngine,
    parse,
    type,
  });
  if (!isLatest()) return;
  commitOutcome(tab, outcome);
}

/**
 * Applies the latest source text of every diagram
 *
 * Text that doesn't parse fails again and keeps its error.
 *
 * @param {Object} [capabilities] Options for applySource, used for every diagram
 * @returns {Promise<void[]>}
 */
export function applyAllSources(capabilities) {
  const { diagrams } = useDiagramStore.getState();
  return Promise.all(
    Object.entries(diagrams).map(([tab, diagram]) =>
      applySource(tab, diagram.text, capabilities),
    ),
  );
}
