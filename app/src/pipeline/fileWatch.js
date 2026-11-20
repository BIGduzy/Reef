import { useDiagramStore } from "../stores/diagramStore";
import { applySource } from "./applySource";
import { projectFiles } from "./projectFiles";

/**
 * Brings a change made to a diagram file outside Reef into the app
 *
 * A changed file's text is applied like any other text, so text that doesn't parse keeps the last
 * good diagram. The newest write wins, also over text the user changed but that isn't saved yet. A
 * new file is loaded without opening it in a tab. A deleted file's diagram and tab are removed. A
 * change to the text the app already holds for the file is ignored.
 *
 * @param {{kind: string, path: string, source?: string}} change Change to the file, `changed` with its text or `removed`
 * @param {Object} [options]
 * @param {(source: string) => Promise<Object>} [options.parse] Parses source text, Mermaid's parser by default
 * @returns {Promise<void>}
 */
export async function applyFileChange(change, { parse } = {}) {
  const { diagrams, addDiagramFile, removeDiagram, setDiskText } =
    useDiagramStore.getState();
  const diagram = diagrams[change.path];

  if (change.kind === "removed") {
    if (diagram) removeDiagram(change.path);
    return;
  }
  if (!diagram) {
    addDiagramFile(change.path, change.source);
  } else {
    if (change.source === diagram.diskText) return;
    setDiskText(change.path, change.source);
  }
  await applySource(change.path, change.source, { parse });
}

/**
 * Brings every change made to a diagram file outside Reef into the app, from now on
 *
 * @param {Object} [options]
 * @param {Object} [options.files] Diagram files to watch, the app's diagram files by default
 * @param {(source: string) => Promise<Object>} [options.parse] Parses source text, Mermaid's parser by default
 * @returns {() => void} Stops watching
 */
export function startFileWatch({ files = projectFiles(), parse } = {}) {
  return files.watch((change) => applyFileChange(change, { parse }));
}
