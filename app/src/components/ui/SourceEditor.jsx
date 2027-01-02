import { history, defaultKeymap, historyKeymap } from "@codemirror/commands";
import { syntaxHighlighting } from "@codemirror/language";
import { Annotation, Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import { useEffect, useRef } from "react";
import { inlineDiff, setIncomingText } from "./inlineDiff";
import { mermaidLanguage } from "./mermaidHighlighting";
import { documentLanguage, sourceHighlightStyle } from "./sourceHighlighting";

const INDENT = "    ";
const access = (readOnly) => [
  EditorState.readOnly.of(readOnly),
  EditorView.editable.of(!readOnly),
];

// Marks a change that came from outside the editor, so it isn't reported back as typing.
const fromOutside = Annotation.define();

// Tab inserts four spaces at the caret instead of moving the focus.
const tabInsertsIndent = keymap.of([
  {
    key: "Tab",
    run: (view) => {
      if (view.state.readOnly) return false;
      view.dispatch(view.state.replaceSelection(INDENT));
      return true;
    },
  },
]);

/**
 * Extensions of the side the user edits
 *
 * @param {Object} onChangeRef Ref to the function called with the text after each edit the user makes
 * @returns {Object[]}
 */
function editableExtensions(onChangeRef, language) {
  return [
    lineNumbers(),
    ...(language ? [language, syntaxHighlighting(sourceHighlightStyle)] : []),
    history(),
    tabInsertsIndent,
    keymap.of([...defaultKeymap, ...historyKeymap]),
    EditorView.updateListener.of((update) => {
      if (!update.docChanged) return;
      if (update.transactions.some((tr) => tr.annotation(fromOutside))) return;
      const accepted = update.transactions.some((tr) =>
        tr.isUserEvent("input.diff"),
      );
      onChangeRef.current(update.state.sliceDoc(), accepted);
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
  if (view.state.sliceDoc() === text) return;
  view.dispatch({
    changes: { from: 0, to: view.state.doc.length, insert: text },
    annotations: fromOutside.of(true),
  });
}

/**
 * Source editor with line numbers and optional Mermaid highlighting
 *
 * With incoming text, the differences are shown inline, line by line the way git diff does: the
 * lines the incoming text replaces in red, and the incoming lines in green below them, with controls to
 * accept or reject each line. The text stays editable. Changes from outside the editor replace
 * what it shows without being reported as typing.
 *
 * @param {Object} props
 * @param {string} props.value Text to show
 * @param {(value: string, accepted: boolean) => void} props.onChange Called with the edited text and whether the user accepted a change
 * @param {(choices: Object[]) => void} [props.onReject] Rejects the operations on one source line
 * @param {string} [props.file] Selected file in a multi-file document
 * @param {Function} [props.onAccept] Accept document proposals through the review pipeline
 * @param {string} [props.base] Shared source revision
 * @param {Object} [props.review] Current document review
 * @param {Object} [props.syntax] Optional syntax for a document source
 * @param {boolean} [props.readOnly] Prevent user edits
 * @param {string} [props.view] View id
 * @param {Object} [props.viewOrigin] Initial file location for this view
 * @param {Object} [props.target] File and line selected in the inspector
 * @returns {JSX.Element}
 */
export function SourceEditor({
  value,
  onChange,
  base,
  review,
  onReject,
  file,
  onAccept,
  syntax,
  readOnly = false,
  target,
  view: viewId,
  viewOrigin,
}) {
  const permissions = useRef(new Compartment());
  const hostRef = useRef(null);
  const viewRef = useRef(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const language = file
      ? syntax && documentLanguage(syntax)
      : mermaidLanguage;
    const view = new EditorView({
      parent: hostRef.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          ...editableExtensions(onChangeRef, language),
          permissions.current.of(access(readOnly)),
          ...(value.includes("\r\n")
            ? [EditorState.lineSeparator.of("\r\n")]
            : []),
          inlineDiff(),
        ],
      }),
    });
    viewRef.current = view;
    return () => view.destroy();
    // The view is created once. Later props are applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    viewRef.current.dispatch({
      effects: permissions.current.reconfigure(access(readOnly)),
    });
  }, [readOnly]);

  useEffect(() => replaceText(viewRef.current, value), [value]);

  useEffect(() => {
    viewRef.current.dispatch({
      effects: setIncomingText.of(
        review
          ? {
              text: review.incoming.text,
              base,
              review,
              onReject,
              file,
              onAccept,
            }
          : null,
      ),
    });
  }, [base, review, onReject, file, onAccept]);

  useEffect(() => {
    const view = viewRef.current;
    const line = target?.line ?? viewOrigin?.line;
    if (!line || line < 1) return;
    const anchor = view.state.doc.line(
      Math.min(view.state.doc.lines, line),
    ).from;
    view.dispatch({
      selection: { anchor },
      effects: EditorView.scrollIntoView(anchor, { y: "center" }),
    });
    // Graph refreshes within the same view should never move the cursor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, viewId]);

  return <div className="source-editor" ref={hostRef}></div>;
}
