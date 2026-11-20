import { useDiagramStore } from "../stores/diagramStore";

/**
 * Writes the outcome of a pipeline run to a tab's diagram in one store write
 *
 * An outcome with a matched set is committed. An outcome of a failed run only records the error
 * and keeps the previous matched set. An outcome for a tab that is no longer open, such as a tab
 * renamed during the run, is dropped.
 *
 * @param {string} tab Tab the outcome is for
 * @param {Object} outcome Outcome of the run
 * @returns {void}
 */
export function commitOutcome(tab, outcome) {
  const { diagrams, commitDiagram, setDiagramError } =
    useDiagramStore.getState();
  if (!diagrams[tab]) return;
  if (outcome.graph === undefined) setDiagramError(tab, outcome.error);
  else commitDiagram(tab, outcome);
}
