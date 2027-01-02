import { useCallback, useEffect, useRef, useState } from "react";
import { startRun } from "../../pipeline/latestRun";
import { acceptChange, reviewIncoming } from "../../pipeline/review";
import { applySource } from "../../pipeline/applySource";
import { useDiagramStore } from "../../stores/diagramStore";
import { useConfigStore } from "../../stores/configStore";
import { SourceEditor } from "./SourceEditor";

const COMMIT_DEBOUNCE_MS = 300;
// Extra width added to the measured text width, so a vertical scrollbar never causes a
// horizontal one.
const SCROLLBAR_ALLOWANCE = 18;

// Icon and title of the panel toggle for each panel mode, showing the mode a click switches to.
const TOGGLE_BY_MODE = {
  closed: { icon: "»", title: "Show source" },
  fixed: { icon: "»", title: "Fit to size" },
  fit: { icon: "«", title: "Hide source" },
};

/**
 * CSS class of the source panel for a panel mode
 *
 * @param {string} mode Panel mode, which is closed, fixed or fit
 * @returns {string}
 */
function panelClassName(mode) {
  if (mode === "closed") return "source-panel source-panel-closed";
  if (mode === "fit") return "source-panel source-panel-fit";
  return "source-panel";
}

/**
 * Source of the active diagram or the selected file of a document
 *
 * Highlights the source and shows line numbers. Edits are committed after a short pause. A diagram
 * with changes made outside Reef to review shows the changed file's lines inline in its source,
 * which stays editable. Each changed line can be accepted or rejected.
 * The panel can be closed, shown at a fixed width or fitted to its longest line.
 *
 * @returns {JSX.Element}
 */
export function SourcePanel() {
  const activeTab = useDiagramStore((state) => state.activeTab);
  const diagram = useDiagramStore((state) => state.diagrams[activeTab]);
  const multi = !!diagram?.document?.can?.sourceFiles;
  const locked = diagram?.document?.readOnly ?? {};
  const draft = diagram?.pendingText ?? diagram?.text;
  const review = diagram?.review;
  const files = multi
    ? Object.keys(draft).sort(
        (a, b) =>
          Number(!!locked[a]) - Number(!!locked[b]) || a.localeCompare(b),
      )
    : [];
  // Follow the current view until an explicit file or source link is chosen.
  // Re-parsing a keystroke also recreates graph.origin, so only jump on navigation.
  const target = diagram?.sourceTarget ?? diagram?.graph?.origin;
  const file = multi
    ? files.includes(target?.file)
      ? target.file
      : files[0]
    : activeTab;
  const text = (multi ? draft[file] : draft) ?? "";
  const acceptRows = useCallback(
    (choices) => {
      const current = useDiagramStore.getState().diagrams[activeTab]?.review;
      if (current === review) acceptChange(activeTab, choices);
    },
    [activeTab, review],
  );
  const rejectLine = useCallback(
    (choice) => {
      const current = useDiagramStore.getState().diagrams[activeTab]?.review;
      if (current?.disk === review?.disk) reviewIncoming(activeTab, choice);
    },
    [activeTab, review?.disk],
  );
  const panelRef = useRef(null);
  // Off-screen copy of the text, to measure its full width.
  const measureRef = useRef(null);
  // Edit that isn't committed yet (if any), as { commit, timer }.
  const pendingRef = useRef(null);

  const mode = useConfigStore((state) => state.sourcePanelMode);
  const cycleMode = useConfigStore((state) => state.cycleSourcePanelMode);
  const fitWidth = mode === "fit";

  const [panelWidth, setPanelWidth] = useState(null);

  // Fit mode sizes the panel to its longest line. The width is measured on the off-screen copy,
  // because the editor's own scroll width never shrinks below its current width.
  useEffect(() => {
    if (!fitWidth) return;
    const width = (measureRef.current?.scrollWidth ?? 0) + SCROLLBAR_ALLOWANCE;
    const gutters = panelRef.current?.querySelector(".cm-gutters");
    setPanelWidth(width + (gutters?.offsetWidth ?? 0));
  }, [fitWidth, text, review]);

  // Switching documents flushes the old draft. Switching files inside
  // a document keeps a single debounce timer for the entire model.
  useEffect(() => () => pendingRef.current?.commit(), [activeTab]);

  if (!activeTab || !diagram) {
    return <aside className={panelClassName(mode)}></aside>;
  }
  if (typeof draft !== "string" && !multi) return null;

  const readOnly =
    !!locked[file] ||
    !!diagram.review?.deciding ||
    !!diagram.refreshing ||
    !!diagram.editingGraph;
  const applyEdit = (value, accepted) => {
    const store = useDiagramStore.getState();
    const current = store.diagrams[activeTab];
    if (!current || readOnly) return;
    if (multi) {
      if (!(file in current.text) || current.document.readOnly[file]) return;
      startRun(activeTab);
    }
    store.updateDocument(activeTab, {
      ...(multi
        ? { text: { ...current.text, [file]: value } }
        : { pendingText: value }),
      isSourcePending: true,
    });
    clearTimeout(pendingRef.current?.timer);
    const commit = () => {
      clearTimeout(pendingRef.current?.timer);
      pendingRef.current = null;
      // A file watcher may have refreshed protected inputs while typing.
      const latest = useDiagramStore.getState().diagrams[activeTab];
      if (!latest?.isSourcePending) return;
      applySource(activeTab, latest.pendingText ?? latest.text);
      store.setSourcePending(activeTab, false);
    };
    if (accepted) commit();
    else
      pendingRef.current = {
        commit,
        timer: setTimeout(commit, COMMIT_DEBOUNCE_MS),
      };
  };

  const panelStyle =
    fitWidth && panelWidth ? { width: `${panelWidth}px` } : undefined;
  const toggle = TOGGLE_BY_MODE[mode];

  return (
    <aside className={panelClassName(mode)} style={panelStyle} ref={panelRef}>
      {multi && mode !== "closed" && (
        <>
          <select
            aria-label="Source file"
            className="view-picker"
            value={file}
            onChange={(event) =>
              useDiagramStore.getState().updateDocument(activeTab, {
                sourceTarget: { file: event.target.value },
              })
            }
          >
            {files.map((path) => (
              <option value={path} key={path}>
                {path}
                {locked[path] ? " (read-only)" : ""}
                {review?.changes.some((c) => c.paths.includes(path))
                  ? " •"
                  : ""}
              </option>
            ))}
          </select>
          {locked[file] && (
            <span className="view-owner">
              Read-only · {locked[file].reason}
            </span>
          )}
        </>
      )}
      {file && (
        <SourceEditor
          key={JSON.stringify([activeTab, file])}
          file={multi ? file : undefined}
          syntax={diagram.document?.syntax}
          target={
            multi && target?.file === file ? diagram.sourceTarget : undefined
          }
          viewOrigin={
            multi && !diagram.sourceTarget ? diagram.graph?.origin : undefined
          }
          view={diagram.view}
          readOnly={readOnly}
          onAccept={multi ? acceptRows : undefined}
          value={text}
          onChange={applyEdit}
          base={review?.base[file]}
          review={
            locked[file] || (multi && diagram.isSourcePending) ? null : review
          }
          onReject={rejectLine}
        />
      )}
      <pre className="source-measure" ref={measureRef} aria-hidden="true">
        {text}
      </pre>
      <button
        type="button"
        className="source-panel-toggle"
        title={toggle.title}
        aria-label={toggle.title}
        onClick={cycleMode}
      >
        {toggle.icon}
      </button>
    </aside>
  );
}
