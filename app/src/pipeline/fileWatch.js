import { useDiagramStore } from "../stores/diagramStore";
import { applySource } from "./applySource";
import { defaultParse, editSource } from "./editSource";
import { startRun } from "./latestRun";
import { preferredEngine } from "./preferredEngine";
import { runPipeline } from "./runPipeline";
import { projectFiles } from "./projectFiles";

/**
 * Brings a change made to a diagram file outside Reef into the app
 *
 * A change to a diagram that is already loaded opens a review. The diagram stays as it is, and the
 * changed text is parsed and laid out as the incoming side. A later change replaces the incoming
 * side, and a change to the text the diagram already has closes the review. A deleted file opens a
 * review where everything is removed. A new file is loaded without a review and without opening it
 * in a tab. A change to the text the file was known to hold is ignored.
 *
 * @param {{kind: string, path: string, source?: string}} change Change to the file, `changed` with its text or `removed`
 * @param {Object} [options]
 * @param {(source: string) => Promise<Object>} [options.parse] Parses source text, Mermaid's parser by default
 * @returns {Promise<void>}
 */
export async function applyFileChange(change, { parse = defaultParse } = {}) {
  const store = useDiagramStore.getState();
  const diagram = store.diagrams[change.path];
  // A parse that finishes after a newer change is dropped.
  const { isLatest, signal } = startRun(`${change.path} incoming`);

  if (change.kind === "removed") {
    if (!diagram || diagram.review?.removed) return;
    store.startReview(change.path);
    store.setReviewRemoved(change.path, true);
    store.setReviewIncoming(change.path, null);
    store.setDiskText(change.path, null);
    return;
  }
  if (!diagram) {
    store.addDiagramFile(change.path, change.source);
    await applySource(change.path, change.source, { parse });
    return;
  }
  if (change.source === diagram.diskText) return;
  if (change.source === diagram.text) {
    store.setDiskText(change.path, change.source);
    store.closeReview(change.path);
    return;
  }
  // The review opens before the file's new text is recorded, so the diagram is never written over
  // the change in between.
  store.startReview(change.path);
  store.setReviewRemoved(change.path, false);
  store.setDiskText(change.path, change.source);
  const outcome = await runPipeline(editSource, {
    source: change.source,
    preferredEngine: preferredEngine(change.path),
    parse,
    signal,
  });
  if (!isLatest()) return;
  useDiagramStore
    .getState()
    .setReviewIncoming(change.path, { ...outcome, text: change.source });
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
