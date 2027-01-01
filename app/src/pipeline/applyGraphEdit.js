import { applyEditToGraph } from "../editing/applyEditToGraph";
import { diagramEditing } from "../editing/diagramEditing";
import { idChanges, withCurrentIds } from "../editing/idChanges";
import { useConfigStore } from "../stores/configStore";
import { useDiagramStore } from "../stores/diagramStore";
import { commitOutcome } from "./commitOutcome";
import { defaultParse } from "./editSource";
import { graphEdit } from "./graphEdit";
import { startRun } from "./latestRun";
import { runPipeline } from "./runPipeline";

// Edits being applied per tab, as { isLatest, changes, last, waiting }. The edits of a tab share one
// run, so an edit doesn't make the one before it get dropped.
const edits = new Map();

/**
 * Applies an edit command to a tab's diagram
 *
 * The command changes the graph of the current matched set. The edited graph is turned back into
 * source text, which keeps the comments, front matter and header of the diagram's text, and is
 * parsed and laid out like any other text.
 *
 * Edits of the same tab are applied one after the other, so an edit made while another is still
 * being applied changes the outcome of that one. When the edit before it gave something another id,
 * the command follows it. Edits that aren't applied yet are dropped when a newer run has started for
 * the same tab, such as for typed text.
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
  let line = edits.get(tab);
  if (!line?.isLatest()) {
    line = { isLatest: startRun(tab), changes: [], waiting: 0 };
    edits.set(tab, line);
  }
  const before = line.last;
  const madeAfter = line.changes.length;
  line.waiting += 1;
  const applied = (async () => {
    // An edit that went wrong doesn't stop the ones after it.
    await before?.catch(() => {});
    if (line.isLatest()) await applyNow(tab, command, madeAfter, line, parse);
  })();
  line.last = applied;
  try {
    await applied;
  } finally {
    line.waiting -= 1;
    if (line.waiting === 0 && edits.get(tab) === line) edits.delete(tab);
  }
}

/**
 * Applies an edit command to the current matched set of a tab and commits the outcome
 *
 * @param {string} tab Tab of the diagram to edit
 * @param {Object} command Edit command to apply
 * @param {number} madeAfter Number of id changes there were when the command was made
 * @param {Object} line Edits of the tab being applied
 * @param {(source: string) => Promise<Object>} parse Parses source text
 * @returns {Promise<void>}
 */
async function applyNow(tab, command, madeAfter, line, parse) {
  const diagram = useDiagramStore.getState().diagrams[tab];
  // The tab can be closed or renamed while the edit waits.
  if (!diagram) return;
  const { type, graph, text } = diagram;
  const current = withCurrentIds(command, graph, line.changes.slice(madeAfter));
  const outcome = await runPipeline(graphEdit, {
    type,
    graph,
    text,
    command: current,
    preferredEngine: useConfigStore.getState().layoutEngine,
    parse,
  });
  if (!line.isLatest()) return;
  commitOutcome(tab, outcome);
  if (outcome.graph !== undefined)
    line.changes.push(
      idChanges(graph, applyEditToGraph(graph, current), diagramEditing(type)),
    );
}
