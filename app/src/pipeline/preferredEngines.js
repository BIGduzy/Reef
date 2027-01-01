import { DEFAULT_ENGINES } from "../domain/layout";
import { useConfigStore } from "../stores/configStore";
import { useDiagramStore } from "../stores/diagramStore";

/**
 * Names of the layout engines to lay a tab's diagram out with, see DEFAULT_ENGINES
 *
 * Only the diagram that is shown gets the engine the user prefers, which can take long. Any other
 * diagram gets the default one, and is laid out again when it is shown, see startLayoutSync.
 *
 * @param {string} tab Tab of the diagram
 * @returns {{plain: string, styled: string|null}}
 */
export function preferredEngines(tab) {
  return useDiagramStore.getState().activeTab === tab
    ? useConfigStore.getState().layoutEngines
    : DEFAULT_ENGINES;
}
