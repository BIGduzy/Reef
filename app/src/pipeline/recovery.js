import { useDiagramStore, isSyncedWithDisk } from "../stores/diagramStore";
import { fileMap } from "./documents";

const key = (project) => "reef:drafts:" + project;

/** Reads private, per-window recovery data, scoped to the authorized project
 * @param {string} project Server project identity
 * @returns {Object} Drafts by document id
 */
export function drafts(project) {
  if (!project || typeof sessionStorage === "undefined") return {};
  try {
    return JSON.parse(sessionStorage.getItem(key(project)) ?? "{}");
  } catch {
    return {};
  }
}

/** Persists only unsaved documents, never renderer state or executable code
 * @returns {Function} Stops saving browser session data
 */
export function startRecovery() {
  let last;
  return useDiagramStore.subscribe(({ project, diagrams, projectStatus }) => {
    if (!project || projectStatus !== "open" || last === diagrams) return;
    last = diagrams;
    const pending = {};
    for (const [id, d] of Object.entries(diagrams)) {
      if (!d.review && isSyncedWithDisk(d) && !d.discard) continue;
      const authored = (files) =>
        Object.fromEntries(
          Object.entries(files).filter(
            ([path]) => !d.document?.readOnly?.[path],
          ),
        );
      const review = d.review ?? d.resolution;
      pending[id] = {
        base: authored(review?.base ?? fileMap(id, d.diskText)),
        draft: authored(fileMap(id, d.pendingText ?? d.text)),
        decisions: review?.decisions,
        view: d.view,
        added: review?.added,
        discard: d.discard,
        expected: d.discard ? d.diskText : undefined,
      };
    }
    try {
      if (Object.keys(pending).length)
        sessionStorage.setItem(key(project), JSON.stringify(pending));
      else sessionStorage.removeItem(key(project));
    } catch {
      useDiagramStore.setState({
        projectError:
          "Browser storage is full. Keep this window open until the draft is saved.",
      });
    }
  });
}
