import { useCallback, useEffect, useRef, useState } from "react";
import { reviewIncoming } from "../../pipeline/review";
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
 * Panel with the Mermaid source of the active diagram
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
  const hasDiagram = useDiagramStore(
    (state) => !!state.diagrams[state.activeTab],
  );
  const source = useDiagramStore(
    (state) => state.diagrams[state.activeTab]?.text,
  );
  // Text of the changed file under review (if any), empty for a deleted file.
  const incoming = useDiagramStore((state) => {
    const review = state.diagrams[state.activeTab]?.review;
    if (!review) return null;
    if (review.removed) return "";
    return review.incoming?.text ?? null;
  });
  const rejectLine = useCallback(
    (previous, next) => {
      const review = useDiagramStore.getState().diagrams[activeTab]?.review;
      if (review?.incoming?.text === previous) reviewIncoming(activeTab, next);
    },
    [activeTab],
  );
  const removed = useDiagramStore(
    (state) => state.diagrams[state.activeTab]?.review?.removed,
  );
  const setSourcePending = useDiagramStore((state) => state.setSourcePending);
  const panelRef = useRef(null);
  // Off-screen copy of the text, to measure its full width.
  const measureRef = useRef(null);
  // Edit that isn't committed yet (if any), as { tab, value, timer }.
  const pendingRef = useRef(null);

  const mode = useConfigStore((state) => state.sourcePanelMode);
  const cycleMode = useConfigStore((state) => state.cycleSourcePanelMode);
  const fitWidth = mode === "fit";

  const [text, setText] = useState(source ?? "");
  const [panelWidth, setPanelWidth] = useState(null);

  // Fit mode sizes the panel to its longest line. The width is measured on the off-screen copy,
  // because the editor's own scroll width never shrinks below its current width.
  useEffect(() => {
    if (!fitWidth) return;
    const width = (measureRef.current?.scrollWidth ?? 0) + SCROLLBAR_ALLOWANCE;
    const gutters = panelRef.current?.querySelector(".cm-gutters");
    setPanelWidth(width + (gutters?.offsetWidth ?? 0));
  }, [fitWidth, text, incoming]);

  // Loads the source of the newly active tab and commits the pending edit (if any) of the tab
  // that was left. It only depends on activeTab, so the panel's own commits don't reset the text.
  useEffect(() => {
    setText(source ?? "");
    return () => {
      const pending = pendingRef.current;
      if (pending) {
        clearTimeout(pending.timer);
        applySource(pending.tab, pending.value);
        setSourcePending(pending.tab, false);
        pendingRef.current = null;
      }
    };
  }, [activeTab]);

  // Shows source changes made outside the panel. Skipped while an edit is pending, so it never
  // overwrites what the user is typing.
  useEffect(() => {
    if (pendingRef.current) return;
    setText(source ?? "");
  }, [source]);

  if (!activeTab || !hasDiagram) {
    return <aside className={panelClassName(mode)}></aside>;
  }

  // Group quick keystrokes, but take an accepted change right away so a later review decision
  // cannot be overwritten by the timer.
  const applyEdit = (value, accepted) => {
    setText(value);
    setSourcePending(activeTab, true);

    if (pendingRef.current) clearTimeout(pendingRef.current.timer);
    const commit = () => {
      applySource(activeTab, value);
      setSourcePending(activeTab, false);
      pendingRef.current = null;
    };
    if (accepted) commit();
    else {
      const timer = setTimeout(commit, COMMIT_DEBOUNCE_MS);
      pendingRef.current = { tab: activeTab, value, timer };
    }
  };

  const panelStyle =
    fitWidth && panelWidth ? { width: `${panelWidth}px` } : undefined;
  const toggle = TOGGLE_BY_MODE[mode];

  return (
    <aside className={panelClassName(mode)} style={panelStyle} ref={panelRef}>
      <SourceEditor
        key={activeTab}
        value={text}
        onChange={applyEdit}
        incoming={incoming}
        onReject={removed ? undefined : rejectLine}
      />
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
