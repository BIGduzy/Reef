import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, WidgetType } from "@codemirror/view";
import { diffHunks } from "../../domain/diff";

// Sets the incoming text the editor's text is compared with, or null for none.
export const setIncomingText = StateEffect.define();

// Incoming text the editor's text is compared with (if any).
const incomingText = StateField.define({
  create: () => null,
  update(value, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(setIncomingText)) return effect.value;
    }
    return value;
  },
});

// Line of the text that a hunk replaces.
const replacedLine = Decoration.line({ class: "cm-diff-replaced" });

/**
 * Change that takes one hunk of the incoming text into the text
 *
 * @param {Object} doc Text of the editor
 * @param {Object} hunk Hunk from diffHunks
 * @returns {{from: number, to: number, insert: string}}
 */
function takeHunk(doc, hunk) {
  const added = hunk.addedLines.join("\n");
  if (hunk.removedCount > 0) {
    const first = doc.line(hunk.fromLine + 1);
    const last = doc.line(hunk.fromLine + hunk.removedCount);
    if (hunk.addedLines.length > 0)
      return { from: first.from, to: last.to, insert: added };
    // Removing lines also removes one line break around them.
    if (last.to < doc.length)
      return { from: first.from, to: last.to + 1, insert: "" };
    return { from: Math.max(first.from - 1, 0), to: last.to, insert: "" };
  }
  if (hunk.fromLine < doc.lines) {
    const { from } = doc.line(hunk.fromLine + 1);
    return { from, to: from, insert: `${added}\n` };
  }
  return { from: doc.length, to: doc.length, insert: `\n${added}` };
}

/**
 * Where the incoming lines of a hunk are shown
 *
 * Below the lines the hunk replaces, or above the line the hunk inserts before, or at the end.
 *
 * @param {Object} doc Text of the editor
 * @param {Object} hunk Hunk from diffHunks
 * @returns {{pos: number, side: number}}
 */
function widgetPlace(doc, hunk) {
  if (hunk.removedCount > 0)
    return { pos: doc.line(hunk.fromLine + hunk.removedCount).to, side: 1 };
  if (hunk.fromLine < doc.lines)
    return { pos: doc.line(hunk.fromLine + 1).from, side: -1 };
  return { pos: doc.length, side: 1 };
}

// Lines of the incoming text that a hunk brings, with a button that takes them.
class IncomingLines extends WidgetType {
  constructor(hunk) {
    super();
    this.hunk = hunk;
  }

  eq(other) {
    return (
      other.hunk.fromLine === this.hunk.fromLine &&
      other.hunk.removedCount === this.hunk.removedCount &&
      other.hunk.addedLines.join("\n") === this.hunk.addedLines.join("\n")
    );
  }

  toDOM(view) {
    const block = document.createElement("div");
    block.className = "cm-diff-incoming";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "source-diff-accept";
    button.textContent = "✓";
    button.title = "Accept this change";
    button.setAttribute("aria-label", "Accept this change");
    button.onmousedown = (event) => event.preventDefault();
    button.onclick = () =>
      view.dispatch({
        changes: takeHunk(view.state.doc, this.hunk),
        userEvent: "input.diff",
      });
    block.append(button);
    const lines = this.hunk.addedLines;
    for (const text of lines) {
      const line = document.createElement("div");
      line.className = "cm-diff-incoming-line";
      line.textContent = text || "​";
      block.append(line);
    }
    if (lines.length === 0) {
      const note = document.createElement("div");
      note.className = "cm-diff-incoming-line cm-diff-incoming-removal";
      note.textContent = "Remove these lines";
      block.append(note);
    }
    return block;
  }

  ignoreEvent() {
    return false;
  }
}

/**
 * Decorations that mark the differences of the text with the incoming text
 *
 * @param {Object} state Editor state
 * @returns {Object} Decoration set
 */
function diffDecorations(state) {
  const incoming = state.field(incomingText);
  if (incoming === null) return Decoration.none;
  const doc = state.doc;
  const ranges = [];
  for (const hunk of diffHunks(doc.toString(), incoming)) {
    for (let i = 0; i < hunk.removedCount; i++)
      ranges.push(replacedLine.range(doc.line(hunk.fromLine + i + 1).from));
    const { pos, side } = widgetPlace(doc, hunk);
    const widget = new IncomingLines(hunk);
    ranges.push(Decoration.widget({ widget, block: true, side }).range(pos));
  }
  return Decoration.set(ranges, true);
}

// Marks of the differences, made again whenever the text or the incoming text changes.
const diffMarks = StateField.define({
  create: (state) => diffDecorations(state),
  update(decorations, transaction) {
    const incomingChanged = transaction.effects.some((e) =>
      e.is(setIncomingText),
    );
    if (!transaction.docChanged && !incomingChanged) return decorations;
    return diffDecorations(transaction.state);
  },
  provide: (field) => EditorView.decorations.from(field),
});

/**
 * Editor extension that shows the differences with incoming text inline, line by line the way
 * git diff does
 *
 * The lines of the text that the incoming text replaces are marked, and the incoming lines are
 * shown below them, each block with a button that takes it into the text. The incoming text is
 * set with the setIncomingText effect.
 *
 * @returns {Object[]}
 */
export function inlineDiff() {
  return [incomingText, diffMarks];
}
