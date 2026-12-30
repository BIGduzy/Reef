import { history, defaultKeymap, historyKeymap } from "@codemirror/commands";
import { syntaxHighlighting } from "@codemirror/language";
import { Annotation, EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import { useEffect, useRef } from "react";
import { inlineDiff, setIncomingText } from "./inlineDiff";
import { mermaidHighlightStyle, mermaidLanguage } from "./mermaidHighlighting";

const INDENT = "    ";

// Marks a change that came from outside the editor, so it isn't reported back as typing.
const fromOutside = Annotation.define();

// Tab inserts four spaces at the caret instead of moving the focus.
const tabInsertsIndent = keymap.of([
  {
    key: "Tab",
    run: (view) => {
      view.dispatch(view.state.replaceSelection(INDENT));
      return true;
    },
  },
]);

// Line numbers and Mermaid highlighting.
const shownAsSource = [
  lineNumbers(),
  mermaidLanguage,
  syntaxHighlighting(mermaidHighlightStyle),
];

/**
 * Extensions of the side the user edits
 *
 * @param {Object} onChangeRef Ref to the function called with the text after each edit the user makes
 * @returns {Object[]}
 */
function editableExtensions(onChangeRef) {
  return [
    ...shownAsSource,
    history(),
    tabInsertsIndent,
    keymap.of([...defaultKeymap, ...historyKeymap]),
    EditorView.updateListener.of((update) => {
      if (!update.docChanged) return;
      if (update.transactions.some((tr) => tr.annotation(fromOutside))) return;
      const accepted = update.transactions.some((tr) =>
        tr.isUserEvent("input.diff"),
      );
      onChangeRef.current(update.state.doc.toString(), accepted);
    }),
  ];
}

/**
 * Replaces the text of an editor without reporting it as typing
 *
 * @param {EditorView} view Editor to change
 * @param {string} text Text to show
 * @returns {void}
 */
function replaceText(view, text) {
  if (view.state.doc.toString() === text) return;
  view.dispatch({
    changes: { from: 0, to: view.state.doc.length, insert: text },
    annotations: fromOutside.of(true),
  });
}

/**
 * Editor for Mermaid source with line numbers and highlighting
 *
 * With incoming text, the differences are shown inline, line by line the way git diff does: the
 * lines the incoming text replaces in red, and the incoming lines in green below them, with controls to
 * accept or reject each line. The text stays editable. Changes from outside the editor replace
 * what it shows without being reported as typing.
 *
 * @param {Object} props
 * @param {string} props.value Text to show
 * @param {(value: string, accepted: boolean) => void} props.onChange Called with the edited text and whether the user accepted a change
 * @param {(previous: string, next: string) => void} [props.onReject] Called with the incoming text before and after rejecting a line
 * @param {string|null} [props.incoming] Incoming text to compare with (if any)
 * @returns {JSX.Element}
 */
export function SourceEditor({ value, onChange, incoming = null, onReject }) {
  const hostRef = useRef(null);
  const viewRef = useRef(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const view = new EditorView({
      parent: hostRef.current,
      state: EditorState.create({
        doc: value,
        extensions: [...editableExtensions(onChangeRef), inlineDiff()],
      }),
    });
    viewRef.current = view;
    return () => view.destroy();
    // The view is created once. Later props are applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => replaceText(viewRef.current, value), [value]);

  useEffect(() => {
    viewRef.current.dispatch({
      effects: setIncomingText.of(
        incoming === null ? null : { text: incoming, onReject },
      ),
    });
  }, [incoming, onReject]);

  return <div className="source-editor" ref={hostRef}></div>;
}
