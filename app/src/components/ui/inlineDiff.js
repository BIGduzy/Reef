import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, WidgetType } from "@codemirror/view";
import { diffHunks } from "../../domain/diff";
import { sourceRows } from "../../domain/diff/sourceRows";
import { reviewLines } from "../../domain/mermaid/reviewLines";

// A snapshot of the incoming revision and its line decisions.
export const setIncomingText = StateEffect.define();

const incomingText = StateField.define({
  create: () => null,
  update(value, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(setIncomingText)) return effect.value;
    }
    return value;
  },
});

const replacedLine = Decoration.line({ class: "cm-diff-replaced" });

function widgetPlace(doc, hunk) {
  if (hunk.removedCount > 0)
    return { pos: doc.line(hunk.fromLine + hunk.removedCount).to, side: 1 };
  if (hunk.fromLine < doc.lines)
    return { pos: doc.line(hunk.fromLine + 1).from, side: -1 };
  return { pos: doc.length, side: 1 };
}

function actionButton(name, label, icon, action, disabled = false) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "source-diff-" + name;
  button.textContent = icon;
  button.title = label;
  button.setAttribute("aria-label", label);
  button.onmousedown = (event) => event.preventDefault();
  button.onclick = action;
  button.disabled = disabled;
  return button;
}

// Only adjacent rows share an Accept block button. A human edit between
// them is never part of a block, or presented as a change to undo.
function blocks(rows) {
  const hunks = [];
  for (const row of rows) {
    let hunk = hunks.at(-1);
    if (!hunk || hunk.fromLine + hunk.removedCount !== row.fromLine) {
      hunk = { fromLine: row.fromLine, removedCount: 0, rows: [] };
      hunks.push(hunk);
    }
    hunk.rows.push(row);
    hunk.removedCount += row.removedCount;
  }
  return hunks;
}

class IncomingLines extends WidgetType {
  constructor(rows, snapshot) {
    super();
    this.rows = rows;
    this.snapshot = snapshot;
  }

  eq(other) {
    return (
      other.snapshot === this.snapshot &&
      other.rows.length === this.rows.length &&
      other.rows.every(
        (row, i) =>
          row.ambiguous === this.rows[i].ambiguous &&
          row.addedLines[0] === this.rows[i].addedLines[0] &&
          row.choices.length === this.rows[i].choices.length &&
          row.choices.every(
            (choice, n) => choice === this.rows[i].choices[n],
          ) &&
          row.fromLine === this.rows[i].fromLine &&
          row.removedCount === this.rows[i].removedCount,
      )
    );
  }

  toDOM(view) {
    const block = document.createElement("div");
    block.className = "cm-diff-incoming";
    const { rows, snapshot } = this;
    const { base, review, onReject } = snapshot;
    const current = () => view.state.field(incomingText) === snapshot;
    const accept = (selected) => {
      if (!current()) return;
      if (snapshot.onAccept) {
        snapshot.onAccept([...new Set(selected.flatMap((r) => r.choices))]);
        return;
      }
      const { state } = view;
      const { text } = reviewLines(
        base,
        state.sliceDoc(),
        review.proposals,
        selected.flatMap((r) => r.choices),
        review.human,
      );
      // Leave selections and undo history outside this block intact.
      const first = selected[0].fromLine;
      const last = selected.at(-1);
      const end = last.fromLine + last.removedCount;
      const startOf = (n) =>
        n < state.doc.lines ? state.doc.line(n + 1).from : state.doc.length;
      const from = startOf(first);
      const to = startOf(end);
      const prefix = state.sliceDoc(0, from).length;
      const suffix = state.sliceDoc(to).length;
      view.dispatch({
        changes: { from, to, insert: text.slice(prefix, text.length - suffix) },
        userEvent: "input.diff",
      });
    };
    const disabled = (row) =>
      review.deciding ||
      (snapshot.file && review.loading) ||
      !!review.incoming.error ||
      row.ambiguous ||
      (snapshot.file && row.choices.some((c) => c.conflicts.length)) ||
      row.choices.some((c) => c.blockedBy);
    if (
      rows.length > 1 &&
      (!snapshot.file || new Set(rows.flatMap((r) => r.choices)).size > 1)
    )
      block.append(
        actionButton(
          "block",
          "Accept this block",
          "Accept block",
          () => accept(rows),
          rows.some(disabled),
        ),
      );
    for (const change of rows) {
      const row = document.createElement("div");
      row.className = "cm-diff-incoming-line";
      const number = change.fromLine + 1;
      const grouped =
        snapshot.file &&
        (change.choices.length > 1 ||
          change.choices.some((c) => c.spans.length > 1));
      const label = grouped
        ? "all parts of " + change.choices.map((c) => c.title).join(", ")
        : change.addedLines.length
          ? "incoming line " + (change.line ?? change.choices[0].line)
          : "removal of line " + number;
      row.append(
        actionButton(
          "accept",
          "Accept " + label,
          "✓",
          () => accept([change]),
          disabled(change),
        ),
        actionButton(
          "reject",
          "Reject " + label,
          "×",
          () => {
            if (current()) onReject(change.choices);
          },
          review.deciding || !!(snapshot.file && review.loading),
        ),
      );
      if (grouped) row.append("All parts · ");
      if (!change.addedLines.length) {
        row.classList.add("cm-diff-incoming-removal");
        row.append("Remove line " + number);
      } else row.append(change.addedLines.join("\n") || "\u200b");
      block.append(row);
    }
    return block;
  }

  ignoreEvent() {
    return false;
  }
}

function diffDecorations(state) {
  const incoming = state.field(incomingText);
  if (!incoming) return Decoration.none;
  const { base, review } = incoming;
  const { doc } = state;
  const ranges = [];
  // A deleted file or a change of diagram language needs a whole-file
  // decision. Never offer an individual line that can't be decided alone.
  const hunks = incoming.file
    ? blocks(sourceRows(review, incoming.file, state.sliceDoc()))
    : review.proposals?.[0]?.op
      ? blocks(
          reviewLines(
            base,
            state.sliceDoc(),
            review.proposals,
            review.changes,
            review.human,
          ).rows,
        )
      : diffHunks(doc.toString(), incoming.text);
  for (const hunk of hunks) {
    for (let i = 0; i < hunk.removedCount; i++)
      ranges.push(replacedLine.range(doc.line(hunk.fromLine + i + 1).from));
    if (!hunk.rows) continue;
    const { pos, side } = widgetPlace(doc, hunk);
    const widget = new IncomingLines(hunk.rows, incoming);
    ranges.push(Decoration.widget({ widget, block: true, side }).range(pos));
  }
  return Decoration.set(ranges, true);
}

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
 * Shows incoming line operations next to the editable source
 *
 * @returns {Object[]}
 */
export function inlineDiff() {
  return [incomingText, diffMarks];
}
