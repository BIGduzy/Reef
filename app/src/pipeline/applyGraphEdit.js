import { bridgeFor, fileMap, readView } from "./documents";
import { withCurrentIds } from "../editing/idChanges";
import { useDiagramStore } from "../stores/diagramStore";
import { commitOutcome } from "./commitOutcome";
import { layoutSteps } from "./editSource";
import { graphEdit } from "./graphEdit";
import { startRun, unfinishedEdit } from "./latestRun";
import { preferredEngines } from "./preferredEngines";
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
 * is then made on the edited diagram, and only the newest of the two is laid out. When the edit
 * before it gave something another id, the command follows it. When the newer edit can't be made,
 * the one before it is laid out after all.
 *
 * Reviews and multi-file documents wait for a valid draft. For ordinary Mermaid editing
 * while text is pending or doesn't parse, the command edits the graph of the last text that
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
  const state = useDiagramStore.getState();
  const diagram = state.diagrams[tab];
  const lockSource = diagram?.document?.can?.sourceFiles;
  // Refuse the gesture before startRun can cancel an in-flight validation.
  if (
    (lockSource || diagram?.review) &&
    (diagram.isSourcePending || diagram.text !== diagram.source)
  ) {
    if (diagram.error?.kind !== "parse")
      state.setDiagramError(tab, {
        kind: "edit",
        message: "Finish editing the draft source before changing the diagram.",
      });
    return;
  }
  if (lockSource) state.updateDocument(tab, { editingGraph: true });
  const applying = applyCommandToTab(tab, command, options);
  inProgress.add(applying);
  try {
    await applying;
  } finally {
    inProgress.delete(applying);
    if (lockSource && !unfinishedEdit(tab))
      useDiagramStore.getState().updateDocument(tab, { editingGraph: false });
  }
}

async function applyCommandToTab(tab, command, { parse } = {}) {
  const unfinished = unfinishedEdit(tab);
  const run = startRun(tab);
  const { promise: edit, resolve: settleEdit } = Promise.withResolvers();
  run.edit = edit;
  const earlier = unfinished && (await unfinished);

  // Leaves the diagram as the edit before this one made it (if any), which gave way to this one.
  const keepEarlier = async (error) => {
    settleEdit(earlier);
    if (!earlier || !run.isLatest()) return { error };
    const { type, graph, text } = earlier;
    const outcome = await runPipeline(layoutSteps, {
      source: text,
      type,
      graph,
      preferredEngines: preferredEngines(tab),
      signal: run.signal,
    });
    return { ...outcome, error: error ?? outcome.error };
  };
  const commit = (outcome) => {
    if (!run.isLatest()) return;
    run.edit = null;
    commitOutcome(tab, outcome);
  };

  try {
    const diagram = useDiagramStore.getState().diagrams[tab];
    const before = earlier ?? diagram;
    // The tab can be closed while the edit waits.
    if (!before || !diagram || diagram.review?.deciding) return;
    const bridge = bridgeFor(tab, parse);
    const { type, graph, text } = before;
    const changes = earlier?.changes ?? [];
    const current = withCurrentIds(command, graph, changes);
    const outcome = await runPipeline(graphEdit, {
      type,
      graph,
      text,
      command: current,
      bridge,
      document: diagram.document ?? bridge.document,
      view: diagram.view,
      preferredEngines: preferredEngines(tab),
      signal: run.signal,
      parse: async (source, ids) => {
        const parsed = await readView(
          bridge,
          fileMap(tab, source),
          diagram.view,
        );
        if (!parsed.error)
          settleEdit({
            type: parsed.type,
            graph: parsed.graphModel,
            text: source,
            changes: ids ? [...changes, ids] : changes,
          });
        return parsed;
      },
    });
    commit(
      ["parse", "edit"].includes(outcome.error?.kind)
        ? await keepEarlier(outcome.error)
        : outcome,
    );
  } catch (error) {
    if (earlier) commit(await keepEarlier(null));
    throw error;
  } finally {
    // An edit that failed leaves the diagram as it was for the next one.
    settleEdit(earlier);
    run.edit = null;
  }
}
