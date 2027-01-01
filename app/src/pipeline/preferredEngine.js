import { DEFAULT_ENGINE } from "../domain/layout";
import { useConfigStore } from "../stores/configStore";
import { useDiagramStore } from "../stores/diagramStore";

/**
 * Name of the layout engine to lay a tab's diagram out with
 *
 * Only the diagram that is shown gets the engine the user prefers, which can take long. Any other
 * diagram gets the default one, and is laid out again when it is shown, see startLayoutSync.
 *
 * @param {string} tab Tab of the diagram
 * @returns {string}
 */
export function preferredEngine(tab) {
  return useDiagramStore.getState().activeTab === tab
    ? useConfigStore.getState().layoutEngine
    : DEFAULT_ENGINE;
}
