import { mermaidBridge } from "./mermaidBridge";
import { remoteBridge, buffer } from "./documents";
import { drafts } from "./recovery";
import { refreshInputs } from "./fileWatch";
import { receive } from "./review";
import { useDiagramStore } from "../stores/diagramStore";
import { whenEdited } from "./applyGraphEdit";
import { applySource } from "./applySource";
import { whenWritten } from "./diskSync";
import { projectFiles } from "./projectFiles";

/**
 * Opens the diagrams of the working directory
 *
 * Every diagram file gets a tab and its source is applied. When the working directory can't be
 * read, the project gets that error instead.
 *
 * @param {Object} [options]
 * @param {Object} [options.files] Diagram files to read, the app's diagram files by default
 * @param {(source: string) => Promise<Object>} [options.parse] Parses source text, Mermaid's parser by default
 * @returns {Promise<void>}
 */
export async function openProject({ files = projectFiles(), parse } = {}) {
  let project;
  try {
    project = await files.read();
  } catch (error) {
    useDiagramStore.getState().setProjectError(error.message);
    return;
  }
  await loadProject(project, parse);
}

/**
 * Opens the diagrams of another folder, which becomes the working directory
 *
 * The diagrams of the current folder are closed, along with their tabs and reviews, once every
 * change is written to its file. Rejects with the reason when the folder can't be opened, and
 * then the current folder stays open.
 *
 * @param {string} path Path of the folder as typed, which may start with ~ or be relative to the working directory
 * @param {Object} [options]
 * @param {Object} [options.files] Diagram files to read, the app's diagram files by default
 * @param {(source: string) => Promise<Object>} [options.parse] Parses source text, Mermaid's parser by default
 * @returns {Promise<void>}
 */
export async function switchProject(
  path,
  { files = projectFiles(), parse } = {},
) {
  await whenEdited();
  const { diagrams } = useDiagramStore.getState();
  await Promise.all(Object.keys(diagrams).map(whenWritten));
  await loadProject(await files.open(path), parse);
}

/**
 * Loads a project's diagrams into the app and applies each source
 *
 * @param {{path: string, files: {path: string, source: string}[]}} project Working directory and its diagram files
 * @param {(source: string) => Promise<Object>} [parse] Parses source text
 * @returns {Promise<void>}
 */
async function loadProject(project, parse) {
  const saved = drafts(project.project);
  const files = Object.fromEntries(
    project.files.map((f) => [f.path, f.source]),
  );
  const remote = project.documents && remoteBridge();
  const documents =
    project.documents ??
    [...new Set([...Object.keys(files), ...Object.keys(saved)])].map(
      (id) => mermaidBridge(id).document,
    );
  const records = documents.map((document) => {
    const { id, paths, readOnly } = document;
    const disk = Object.fromEntries(
      paths.filter((path) => path in files).map((path) => [path, files[path]]),
    );
    const restore = saved[id];
    const draft = restore ? refreshInputs(restore.draft, disk, readOnly) : disk;
    const source = buffer(document, draft);
    return {
      path: id,
      source,
      restore,
      disk,
      state: {
        document,
        bridge: remote ?? mermaidBridge(id, parse),
        view: restore?.view,
        diskText:
          document.can.text && !(id in disk) ? null : buffer(document, disk),
        resolution: restore,
        refreshing: !!restore,
      },
    };
  });
  const store = useDiagramStore.getState();
  store.setProject(project.path, records, project.project, { manage: !remote });
  await Promise.all(
    records.map(async ({ path, source, state, restore, disk }) => {
      if (remote || restore) store.openDiagram(path);
      await applySource(path, source);
      if (restore) {
        const base = refreshInputs(restore.base, disk, state.document.readOnly);
        if ((restore.discard || (restore.added && !source)) && !(path in disk))
          store.removeDiagram(path);
        else if (restore.discard && disk[path] === restore.expected)
          store.updateDocument(path, { discard: true });
        else await receive(path, disk, { ...restore, base });
        store.updateDocument(path, { refreshing: false });
      }
    }),
  );
}
