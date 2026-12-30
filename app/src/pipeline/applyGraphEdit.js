import { useDiagramStore } from "../stores/diagramStore";
import { commitOutcome } from "./commitOutcome";
import { defaultParse } from "./editSource";
import { graphEdit } from "./graphEdit";
import { startRun, unfinishedEdit } from "./latestRun";
import { preferredEngine } from "./preferredEngine";
import { runPipeline } from "./runPipeline";

// Edits that aren't in the store yet.
const inProgress = new Set();

/**
 * Waits until every edit made so far is in the store
 *
 * @returns {Promise<void>}
 */
export async function whenEdited() {
  await Promise.allSettled(inProgress);
}

/**
 * Applies an edit command to a tab's diagram
 *
 * The command changes the graph of the current matched set. The edited graph is turned back into
 * source text, which keeps the comments, front matter and header of the diagram's text, and is
 * parsed and laid out like any other text. The outcome is dropped when a newer run has started for
 * the same tab.
 *
 * A layout can take long, so an edit can come while the one before it is still being laid out. It
 * is then made on the edited diagram, and only the newest of the two is laid out.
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
export async function applyGraphEdit(tab, command, options) {
  const applying = applyCommandToTab(tab, command, options);
  inProgress.add(applying);
  try {
    await applying;
  } finally {
    inProgress.delete(applying);
  }
}

async function applyCommandToTab(tab, command, { parse = defaultParse } = {}) {
  const earlier = unfinishedEdit(tab);
  const run = startRun(tab);
  const { promise: edit, resolve: settleEdit } = Promise.withResolvers();
  run.edit = edit;
  try {
    const before =
      (earlier && (await earlier)) ?? useDiagramStore.getState().diagrams[tab];
    const outcome = await runPipeline(graphEdit, {
      type: before.type,
      graph: before.graph,
      text: before.text,
      command,
      preferredEngine: preferredEngine(tab),
      signal: run.signal,
      parse: async (source) => {
        const parsed = await parse(source);
        settleEdit(
          parsed.error
            ? null
            : { type: parsed.type, graph: parsed.graphModel, text: source },
        );
        return parsed;
      },
    });
    if (!run.isLatest()) return;
    run.edit = null;
    commitOutcome(tab, outcome);
  } finally {
    // An edit that failed leaves the diagram as it was for the next one.
    settleEdit(null);
    run.edit = null;
  }
}
