import { useConfigStore } from "../stores/configStore";
import { useDiagramStore } from "../stores/diagramStore";

/**
 * Reveal a source location, even when the shared panel is folded.
 * @param {string} tab Document id
 * @param {Object} target Relative file and one-based line
 */
export function openSource(tab, target) {
  const config = useConfigStore.getState();
  if (config.sourcePanelMode === "closed") config.cycleSourcePanelMode();
  useDiagramStore
    .getState()
    .updateDocument(tab, { sourceTarget: { ...target } });
}
