import { typedDiagramPath, useDiagramStore } from "../stores/diagramStore";
import { applySource } from "./applySource";
import { whenWritten } from "./diskSync";
import { unfinishedEdit } from "./latestRun";
import { projectFiles } from "./projectFiles";

/**
 * Renames a diagram, its file and its tab, and moves them to another directory (if any)
 *
 * The new path is relative to the working directory, and the diagram file extension is added. A
 * blank or unchanged path keeps the old one. A path that is taken or not valid keeps the old one
 * and gives the diagram an error. The diagram's text is applied again under the new path, since a
 * run that was still going is dropped.
 *
 * @param {string} tab Tab of the diagram to rename
 * @param {string} rawName Path the user typed, such as flows/edit-source
 * @param {Object} [options]
 * @param {Object} [options.files] Diagram files to rename the file in, the app's diagram files by default
 * @param {(source: string) => Promise<Object>} [options.parse] Parses source text, Mermaid's parser by default
 * @returns {Promise<void>}
 */
export async function renameDiagram(
  tab,
  rawName,
  { files = projectFiles(), parse } = {},
) {
  const { diagrams, stopRename, renameTab, setDiagramError } =
    useDiagramStore.getState();
  const newPath = typedDiagramPath(rawName);
  if (newPath === "" || newPath === tab) {
    stopRename();
    return;
  }
  const refuse = (message) => {
    stopRename();
    setDiagramError(tab, { kind: "write", message });
  };
  if (newPath === null) {
    refuse(`${rawName.trim()} isn't a valid path`);
    return;
  }
  if (diagrams[newPath]) {
    refuse(`${newPath} already exists`);
    return;
  }

  await whenWritten(tab);
  try {
    await files.rename(tab, newPath);
  } catch (error) {
    refuse(error.message);
    return;
  }
  // An edit that is still being laid out belongs to the old path, so its text moves along.
  const edit = unfinishedEdit(tab);
  renameTab(tab, newPath);
  const edited = await edit;
  const { text } = edited ?? useDiagramStore.getState().diagrams[newPath];
  await applySource(newPath, text, { parse });
}
