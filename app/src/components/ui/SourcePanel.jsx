import { useEffect, useRef, useState } from "react";
import { PrismLight as SyntaxHighlighter } from "react-syntax-highlighter";
import mermaid from "react-syntax-highlighter/dist/esm/languages/prism/mermaid";
import { mermaidEditorTheme } from "./mermaidEditorTheme";
import { applySource } from "../../pipeline/applySource";
import { latestSource, useDiagramStore } from "../../stores/diagramStore";
import { useConfigStore } from "../../stores/configStore";

const INDENT = "    ";
const COMMIT_DEBOUNCE_MS = 300;
// Extra width added to the measured text width, so a vertical scrollbar never causes a
// horizontal one.
const SCROLLBAR_ALLOWANCE = 18;

SyntaxHighlighter.registerLanguage("mermaid", mermaid);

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
 * Highlights the source and shows line numbers. Edits are committed after a short pause. The
 * panel can be closed, shown at a fixed width or fitted to its longest line.
 *
 * @returns {JSX.Element}
 */
export function SourcePanel() {
  const activeTab = useDiagramStore((state) => state.activeTab);
  const hasDiagram = useDiagramStore(
    (state) => !!state.diagrams[state.activeTab],
  );
  const source = useDiagramStore((state) =>
    latestSource(state.diagrams[state.activeTab]),
  );
  const setSourcePending = useDiagramStore((state) => state.setSourcePending);
  const highlightRef = useRef(null);
  const gutterRef = useRef(null);
  const textareaRef = useRef(null);
  // Off-screen copy of the text, to measure its full width.
  const measureRef = useRef(null);
  // Edit that isn't committed yet (if any), as { tab, value, timer }.
  const pendingRef = useRef(null);

  const mode = useConfigStore((state) => state.sourcePanelMode);
  const cycleMode = useConfigStore((state) => state.cycleSourcePanelMode);
  const fitWidth = mode === "fit";

  const [text, setText] = useState(source ?? "");
  const [editorWidth, setEditorWidth] = useState(null);
  const [panelWidth, setPanelWidth] = useState(null);

  // Fit mode sizes the panel to its longest line. The width is measured on the off-screen copy,
  // because the editor's own scroll width never shrinks below its current width.
  useEffect(() => {
    if (!fitWidth) return;
    const width = (measureRef.current?.scrollWidth ?? 0) + SCROLLBAR_ALLOWANCE;
    setEditorWidth(width);
    setPanelWidth(width + (gutterRef.current?.offsetWidth ?? 0));
  }, [fitWidth, text]);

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

  const lineCount = text.split("\n").length;

  // Shows the edit right away and commits it after a short pause, so quick keystrokes become one
  // commit.
  const applyEdit = (value) => {
    setText(value);
    setSourcePending(activeTab, true);

    if (pendingRef.current) clearTimeout(pendingRef.current.timer);
    const timer = setTimeout(() => {
      applySource(activeTab, value);
      setSourcePending(activeTab, false);
      pendingRef.current = null;
    }, COMMIT_DEBOUNCE_MS);
    pendingRef.current = { tab: activeTab, value, timer };
  };

  const syncScroll = (event) => {
    const { scrollTop, scrollLeft } = event.target;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = scrollTop;
      highlightRef.current.scrollLeft = scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = scrollTop;
    }
  };

  const handleKeyDown = (event) => {
    if (event.key !== "Tab") return;
    event.preventDefault();

    const el = event.target;
    const { selectionStart, selectionEnd, value } = el;
    const next = `${value.slice(0, selectionStart)}${INDENT}${value.slice(selectionEnd)}`;
    applyEdit(next);

    const caret = selectionStart + INDENT.length;
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = caret;
    });
  };

  const editorStyle =
    fitWidth && editorWidth
      ? { flex: "none", width: `${editorWidth}px` }
      : undefined;
  const panelStyle =
    fitWidth && panelWidth ? { width: `${panelWidth}px` } : undefined;
  const toggle = TOGGLE_BY_MODE[mode];

  return (
    <aside className={panelClassName(mode)} style={panelStyle}>
      <div className="source-gutter" ref={gutterRef} aria-hidden="true">
        {Array.from({ length: lineCount }, (_, i) => (
          <div key={i}>{i + 1}</div>
        ))}
      </div>
      <div className="source-editor" style={editorStyle}>
        <div className="source-editor-highlight" ref={highlightRef}>
          <SyntaxHighlighter
            language="mermaid"
            style={mermaidEditorTheme}
            customStyle={{ margin: 0, padding: 0, background: "transparent" }}
            codeTagProps={{ style: { fontFamily: "inherit" } }}
          >
            {text}
          </SyntaxHighlighter>
        </div>
        <textarea
          ref={textareaRef}
          className="source-editor-input"
          value={text}
          spellCheck={false}
          onScroll={syncScroll}
          onKeyDown={handleKeyDown}
          onChange={(event) => applyEdit(event.target.value)}
        />
      </div>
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
