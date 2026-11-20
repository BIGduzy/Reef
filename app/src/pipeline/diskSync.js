import { useDiagramStore } from "../stores/diagramStore";
import { projectFiles } from "./projectFiles";

// Write in progress for each tab (if any). There is one disk, so there is one set of writes.
const writes = new Map();

/**
 * Waits for the write in progress for a tab (if any)
 *
 * @param {string} tab Tab to wait for
 * @returns {Promise<void>}
 */
export function whenWritten(tab) {
  return writes.get(tab) ?? Promise.resolve();
}

/**
 * Whether a diagram's latest text should be written to its file
 *
 * Only text that parsed and laid out is written, and only when the file holds something else. A
 * diagram under review isn't written until the review is closed.
 *
 * @param {Object} diagram Diagram to check
 * @returns {boolean}
 */
function needsWrite(diagram) {
  return (
    !diagram.review &&
    diagram.status === "ready" &&
    diagram.source === diagram.text &&
    diagram.text !== diagram.diskText
  );
}

/**
 * Keeps every diagram's file in step with its latest text
 *
 * Whenever a diagram's latest text has parsed and differs from its file, the text is written to
 * the file. A tab has one write at a time, and a newer text is written once the write before it
 * finishes. When a write fails, the diagram gets the error and that text isn't written again.
 *
 * @param {Object} [options]
 * @param {Object} [options.files] Diagram files to write, the app's diagram files by default
 * @returns {() => void} Stops keeping the files in step
 */
export function startDiskSync({ files = projectFiles() } = {}) {
  // Text whose write failed, for each tab.
  const failed = new Map();

  const sync = () => {
    const { diagrams, setDiskText, setDiagramError } =
      useDiagramStore.getState();
    for (const [tab, diagram] of Object.entries(diagrams)) {
      if (writes.has(tab) || !needsWrite(diagram)) continue;
      if (failed.get(tab) === diagram.text) continue;
      const text = diagram.text;
      const write = files
        .write(tab, text)
        .then(
          () => setDiskText(tab, text),
          (error) => {
            failed.set(tab, text);
            setDiagramError(tab, { kind: "write", message: error.message });
          },
        )
        .finally(() => {
          writes.delete(tab);
          sync();
        });
      writes.set(tab, write);
    }
  };

  const stop = useDiagramStore.subscribe(sync);
  sync();
  return stop;
}
