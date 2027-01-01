import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, WidgetType } from "@codemirror/view";
import { diffHunks } from "../../domain/diff";

// Sets the incoming text and its line rejection action, or null for no review.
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

function actionButton(name, label, icon, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "source-diff-" + name;
  button.textContent = icon;
  button.title = label;
  button.setAttribute("aria-label", label);
  button.onmousedown = (event) => event.preventDefault();
  button.onclick = action;
  return button;
}

// Pair each replacement with the line it replaces. Unpaired lines are additions or removals.
class IncomingLines extends WidgetType {
  constructor(hunk, incomingLine) {
    super();
    this.hunk = hunk;
    this.incomingLine = incomingLine;
  }

  eq(other) {
    return (
      this.incomingLine === other.incomingLine &&
      other.hunk.fromLine === this.hunk.fromLine &&
      other.hunk.removedCount === this.hunk.removedCount &&
      other.hunk.addedLines.length === this.hunk.addedLines.length &&
      other.hunk.addedLines.join("\n") === this.hunk.addedLines.join("\n")
    );
  }

  toDOM(view) {
    const block = document.createElement("div");
    block.className = "cm-diff-incoming";
    const { fromLine, removedCount, addedLines } = this.hunk;
    const accept = (change) =>
      view.dispatch({
        changes: takeHunk(view.state.doc, change),
        userEvent: "input.diff",
      });
    const count = Math.max(removedCount, addedLines.length);
    if (count > 1)
      block.append(
        actionButton("block", "Accept this block", "Accept block", () =>
          accept(this.hunk),
        ),
      );
    for (let i = 0; i < count; i++) {
      const row = document.createElement("div");
      row.className = "cm-diff-incoming-line";
      const change = {
        fromLine: fromLine + Math.min(i, removedCount),
        removedCount: i < removedCount ? 1 : 0,
        addedLines: addedLines.slice(i, i + 1),
      };
      const number = change.fromLine + 1;
      const reject = () => {
        const { doc } = view.state;
        const { text, onReject } = view.state.field(incomingText);
        const lines = text.split("\n");
        const original = change.removedCount ? [doc.line(number).text] : [];
        lines.splice(
          this.incomingLine + Math.min(i, addedLines.length),
          change.addedLines.length,
          ...original,
        );
        onReject(text, lines.join("\n"));
      };
      const label = change.addedLines.length
        ? "incoming line " + (this.incomingLine + i + 1)
        : "removal of line " + number;
      row.append(
        actionButton("accept", "Accept " + label, "✓", () => accept(change)),
        actionButton("reject", "Reject " + label, "×", reject),
      );
      if (!change.addedLines.length) {
        row.classList.add("cm-diff-incoming-removal");
        row.append("Remove line " + number);
      } else row.append(addedLines[i] || "\u200b");
      block.append(row);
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
  let offset = 0;
  for (const hunk of diffHunks(doc.toString(), incoming.text)) {
    for (let i = 0; i < hunk.removedCount; i++)
      ranges.push(replacedLine.range(doc.line(hunk.fromLine + i + 1).from));
    // A deleted file is accepted or restored as a whole in the review bar.
    if (!incoming.onReject) continue;
    const { pos, side } = widgetPlace(doc, hunk);
    const widget = new IncomingLines(hunk, hunk.fromLine + offset);
    offset += hunk.addedLines.length - hunk.removedCount;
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
 * shown below them. Each line can be accepted or rejected separately. The incoming text is
 * set with the setIncomingText effect.
 *
 * @returns {Object[]}
 */
export function inlineDiff() {
  return [incomingText, diffMarks];
}
