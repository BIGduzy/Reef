import { useDiagramStore } from "../stores/diagramStore";
import { commitOutcome } from "./commitOutcome";
import { bridgeFor, fileMap, readView } from "./documents";
import { editSource } from "./editSource";
import { startRun } from "./latestRun";
import { preferredEngines } from "./preferredEngines";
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
export async function applySource(tab, source, { parse, type, view } = {}) {
  const { isLatest, signal } = startRun(tab);
  useDiagramStore.getState().setText(tab, source);
  const bridge = bridgeFor(tab, parse);
  const selected = view ?? useDiagramStore.getState().diagrams[tab]?.view;
  const outcome = await runPipeline(editSource, {
    source,
    preferredEngines: preferredEngines(tab),
    parse: (value) => readView(bridge, fileMap(tab, value), selected),
    type,
    signal,
  });
  if (!isLatest()) return;
  commitOutcome(tab, outcome);
}
