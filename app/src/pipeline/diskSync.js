import { useDiagramStore, isSyncedWithDisk } from "../stores/diagramStore";
import { fileMap, fileChanges } from "./documents";
import { applyFileChange } from "./fileWatch";
import { projectFiles } from "./projectFiles";
import { whenDecided } from "./review";

const writes = new Map();

/** Waits for accepted changes and the resulting save
 * @param {string} tab Document id
 * @returns {Promise<void>}
 */
export async function whenWritten(tab) {
  await whenDecided(tab);
  while (writes.has(tab)) await writes.get(tab);
}

function needsWrite(d) {
  return (
    !d.review &&
    !d.refreshing &&
    !d.isSourcePending &&
    (d.discard ||
      (d.status === "ready" && d.source === d.text && !isSyncedWithDisk(d)))
  );
}

/** Writes validated drafts and returns stale ones to review
 * @param {Object} [options] File service
 * @returns {Function} Stops observing the store
 */
export function startDiskSync({ files = projectFiles() } = {}) {
  const failed = new Map();
  let stopped = false;
  const state = useDiagramStore.getState;
  const sync = () => {
    if (stopped) return;
    for (const [tab, d] of Object.entries(state().diagrams)) {
      if (writes.has(tab) || !needsWrite(d) || failed.get(tab) === d.text)
        continue;
      const expected = fileMap(tab, d.diskText);
      const changes = fileChanges(
        expected,
        d.discard ? {} : fileMap(tab, d.text),
      );
      const save = async () => {
        if (files.save) await files.save(expected, changes);
        else if (d.discard) await files.remove(tab);
        else await files.write(tab, d.text, d.diskText);
        const latest = state().diagrams[tab];
        if (!latest || latest.diskText !== d.diskText || latest.review) return;
        failed.delete(tab);
        if (d.discard) state().removeDiagram(tab);
        else
          state().updateDocument(tab, { diskText: d.text, resolution: null });
      };
      const projectId = state().project;
      const attempt = async (retries) => {
        try {
          await save();
        } catch (failure) {
          let error = failure;
          if (error.status === 409) {
            try {
              const project = await files.read();
              if (project.project === state().project) {
                await applyFileChange({ kind: "snapshot", project });
                const latest = state().diagrams[tab];
                if (!latest || latest.review || latest.diskText !== d.diskText)
                  return;
              }
            } catch (readError) {
              error = readError;
            }
          }
          if (error.status === 409 && retries > 0) {
            await new Promise((resolve) => setTimeout(resolve, 150));
            const latest = state().diagrams[tab];
            if (
              stopped ||
              state().project !== projectId ||
              !latest ||
              latest.text !== d.text ||
              latest.diskText !== d.diskText ||
              !needsWrite(latest)
            )
              return;
            return attempt(retries - 1);
          }
          failed.set(tab, d.text);
          state().setDiagramError(tab, {
            kind: "write",
            message: error.message,
          });
        }
      };
      const write = attempt(3).finally(() => {
        writes.delete(tab);
        sync();
      });
      writes.set(tab, write);
    }
  };
  const stop = useDiagramStore.subscribe(sync);
  sync();
  return () => {
    stopped = true;
    stop();
  };
}
