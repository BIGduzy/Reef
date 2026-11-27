import { useConfigStore } from "../stores/configStore";
import { useDiagramStore } from "../stores/diagramStore";
import { commitOutcome } from "./commitOutcome";
import { defaultParse } from "./editSource";
import { graphEdit } from "./graphEdit";
import { startRun } from "./latestRun";
import { runPipeline } from "./runPipeline";

/**
 * Applies an edit command to a tab's diagram
 *
 * The command changes the graph of the current matched set. The edited graph is turned back into
 * source text, which keeps the comments, front matter and header of the diagram's text, and is
 * parsed and laid out like any other text. The outcome is dropped when a
 * newer run has started for the same tab.
 *
 * While text is pending or doesn't parse, the command edits the graph of the last text that
 * parsed. Pending text isn't seen by the command and replaces this edit once it's committed.
 * Committed text that doesn't parse is replaced by this edit's text.
 *
 * @param {string} tab Tab of the diagram to edit
 * @param {Object} command Edit command to apply
 * @param {Object} [options]
 * @param {(source: string) => Promise<Object>} [options.parse] Parses source text, Mermaid's parser by default
 * @returns {Promise<void>}
 */
export async function applyGraphEdit(
  tab,
  command,
  { parse = defaultParse } = {},
) {
  const isLatest = startRun(tab);
  const { type, graph, text } = useDiagramStore.getState().diagrams[tab];
  const preferredEngine = useConfigStore.getState().layoutEngine;
  const outcome = await runPipeline(graphEdit, {
    type,
    graph,
    text,
    command,
    preferredEngine,
    parse,
  });
  if (!isLatest()) return;
  commitOutcome(tab, outcome);
}
