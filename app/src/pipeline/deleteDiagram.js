import { useDiagramStore } from "../stores/diagramStore";
import { whenWritten } from "./diskSync";
import { projectFiles } from "./projectFiles";

/**
 * Deletes a diagram, its file and its tab
 *
 * A write in progress for the diagram finishes first, so it can't bring the file back. When the
 * file can't be deleted, the diagram stays and gets the error.
 *
 * @param {string} path Path of the diagram to delete
 * @param {Object} [options]
 * @param {Object} [options.files] Diagram files to delete the file from, the app's diagram files by default
 * @returns {Promise<void>}
 */
export async function deleteDiagram(path, { files = projectFiles() } = {}) {
  await whenWritten(path);
  try {
    await files.remove(
      path,
      useDiagramStore.getState().diagrams[path].diskText,
    );
  } catch (error) {
    useDiagramStore
      .getState()
      .setDiagramError(path, { kind: "delete", message: error.message });
    return;
  }
  useDiagramStore.getState().removeDiagram(path);
}
