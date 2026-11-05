// Revision of the newest pipeline run per tab.
const latestRun = new Map();

/**
 * Starts a pipeline run for a tab
 *
 * A run that finishes after a newer run started for the same tab should drop its result.
 *
 * @param {string} tab Tab the run is for
 * @returns {() => boolean} Tells whether this run is still the newest one for the tab
 */
export function startRun(tab) {
  const revision = (latestRun.get(tab) ?? 0) + 1;
  latestRun.set(tab, revision);
  return () => latestRun.get(tab) === revision;
}
