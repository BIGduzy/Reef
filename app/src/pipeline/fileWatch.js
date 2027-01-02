import { useDiagramStore } from "../stores/diagramStore";
import { applySource } from "./applySource";
import { fileChanges, fileMap } from "./documents";
import { whenEdited } from "./applyGraphEdit";
import { mermaidBridge } from "./mermaidBridge";
import { receive } from "./review";
import { projectFiles } from "./projectFiles";

const state = useDiagramStore.getState;

/** Refreshes derived inputs without proposing them for writeback
 * @param {Object} files Source version
 * @param {Object} disk Current files
 * @param {Object} readOnly Reasons by path
 * @returns {Object}
 */
export function refreshInputs(files, disk, readOnly) {
  const result = { ...files };
  for (const path of Object.keys(readOnly)) {
    if (path in disk) result[path] = disk[path];
    else delete result[path];
  }
  return result;
}

async function applySnapshot(project, parse) {
  if (project.project && project.project !== state().project) return;
  const disk = Object.fromEntries(project.files.map((f) => [f.path, f.source]));
  if (!project.documents) {
    for (const path of new Set([
      ...Object.keys(state().diagrams),
      ...Object.keys(disk),
    ]))
      await applyFileChange(
        {
          kind: path in disk ? "changed" : "removed",
          source: disk[path],
          path,
        },
        { parse },
      );
    return;
  }
  await whenEdited();
  for (const document of project.documents) {
    const { id } = document;
    const d = state().diagrams[id];
    if (!d) continue;
    const next = Object.fromEntries(
      document.paths.map((path) => [path, disk[path]]),
    );
    const readOnly = { ...d.document.readOnly, ...document.readOnly };
    const changed = fileChanges(d.diskText, next);
    const policyChanged =
      JSON.stringify(d.document.readOnly) !== JSON.stringify(document.readOnly);
    if (!changed.length && !policyChanged) {
      state().updateDocument(id, { document });
      continue;
    }
    const base = refreshInputs(
      d.review?.base ?? d.resolution?.base ?? d.diskText,
      next,
      readOnly,
    );
    const draft = refreshInputs(d.text, next, readOnly);
    const derived =
      policyChanged || changed.some((change) => change.path in readOnly);
    const authored = fileChanges(base, next).length > 0;
    state().updateDocument(id, { document, refreshing: true });
    try {
      if (derived) await applySource(id, draft);
      if (authored) await receive(id, next, { base });
      else
        state().updateDocument(id, {
          diskText: next,
          review: null,
          resolution: null,
        });
    } finally {
      state().updateDocument(id, { refreshing: false });
    }
  }
}

/** Receives a single file or a complete document snapshot
 * @param {Object} change Server event
 * @param {Object} [options] Source parser override
 * @returns {Promise<void>}
 */
export async function applyFileChange(change, { parse } = {}) {
  if (change.kind === "snapshot") return applySnapshot(change.project, parse);
  if (change.kind === "folder") {
    if (change.project.project !== state().project)
      useDiagramStore.setState({
        projectError:
          "Another window changed the working directory. Reopen this project to save.",
      });
    return;
  }
  if (change.kind === "error")
    return useDiagramStore.setState({ projectError: change.message });
  const { path: id, source } = change;
  const d = state().diagrams[id];
  const removed = change.kind === "removed";
  if ((!d && removed) || (d && d.diskText === (removed ? null : source)))
    return;
  if (removed && (d?.review?.added || d?.discard) && !d.text) {
    state().removeDiagram(id);
    return;
  }
  if (!d) {
    const bridge = mermaidBridge(id, parse);
    state().addDiagramFile(id, "");
    state().updateDocument(id, {
      bridge,
      document: bridge.document,
      refreshing: true,
      diskText: null,
      status: "ready",
      source: "",
    });
  }
  if (
    d &&
    !removed &&
    d.text === source &&
    !d.isSourcePending &&
    !d.review?.added &&
    !d.discard
  ) {
    state().updateDocument(id, {
      diskText: source,
      review: null,
      resolution: null,
    });
    return;
  }
  await receive(id, removed ? {} : fileMap(id, source), {
    parse,
    added: d ? undefined : true,
  });
  if (!d) state().updateDocument(id, { refreshing: false });
}

/** Watches the working directory for external edits
 * @param {Object} [options] File service and parser
 * @returns {Function} Stops watching
 */
export function startFileWatch({ files = projectFiles(), parse } = {}) {
  let queue = Promise.resolve();
  return files.watch((change) => {
    queue = queue
      .then(() => applyFileChange(change, { parse }))
      .catch((error) =>
        useDiagramStore.setState({ projectError: error.message }),
      );
  });
}
