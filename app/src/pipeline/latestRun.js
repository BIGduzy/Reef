// Newest pipeline run per tab, or per other name a run was started for.
const latestRuns = new Map();

/**
 * Starts a pipeline run for a tab, which gives up the run before it
 *
 * Runs that commit something else than the tab's own diagram, such as its review, go by another
 * name. A run that finishes after a newer run started for the same tab should drop its result. The
 * run's signal aborts when that happens, so work that takes long can stop. A run that applies an
 * edit sets `edit` to a promise of the edited diagram as `{ type, graph, text, changes }`, with the
 * id changes of the edits that aren't in the store yet, and back to null once the edit is in the
 * store. When the edit can't be made, the promise gives the diagram the edit before it made (if any).
 *
 * @param {string} tab Tab the run is for, or another name
 * @returns {{isLatest: () => boolean, signal: AbortSignal, edit: Promise<Object|null>|null}}
 */
export function startRun(tab) {
  latestRuns.get(tab)?.giveUp();
  const controller = new AbortController();
  const run = {
    isLatest: () => latestRuns.get(tab) === run,
    signal: controller.signal,
    giveUp: () => controller.abort(),
    edit: null,
  };
  latestRuns.set(tab, run);
  return run;
}

/**
 * Edit of a tab's diagram that isn't in the store yet, because it is still being laid out
 *
 * @param {string} tab Tab of the diagram
 * @returns {Promise<Object|null>|null} The edited diagram, see startRun, or null when there is none
 */
export function unfinishedEdit(tab) {
  return latestRuns.get(tab)?.edit ?? null;
}
