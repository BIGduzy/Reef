import { diffArrays } from "diff";
import { statementKey } from "./keptSource";

const lines = (text) => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
const statement = (line) => {
  if (/^\s*%%/.test(line)) return "%%";
  return statementKey(line) ?? line.trim();
};

// First anchor identical lines, then statements with the same identity.
// In the remaining gaps only pair like kinds. A new node beside a
// reconnection must never replace the old arrow.
const keys = [
  (line) => line,
  statement,
  (line) => statement(line).split(":")[0],
];

function align(ops, oldLines, newLines, at, next, pass) {
  const key = keys[pass];
  const parts = diffArrays(oldLines.map(key), newLines.map(key));
  let i = 0;
  let j = 0;
  for (let p = 0; p < parts.length; p++) {
    const part = parts[p];
    if (!part.removed && !part.added) {
      for (let n = 0; n < part.count; n++) {
        const before = oldLines[i];
        const after = newLines[j];
        if (before !== after)
          ops.push({ at: at + i, next: next + j, before, after });
        i++;
        j++;
      }
      continue;
    }
    const removed = part.removed ? part.count : 0;
    const added = part.added
      ? part.count
      : parts[p + 1]?.added
        ? parts[++p].count
        : 0;
    if (removed && added && keys[pass + 1]) {
      align(
        ops,
        oldLines.slice(i, i + removed),
        newLines.slice(j, j + added),
        at + i,
        next + j,
        pass + 1,
      );
      i += removed;
      j += added;
    } else {
      for (let n = 0; n < removed; n++)
        ops.push({
          at: at + i,
          next: next + j,
          before: oldLines[i++],
          after: null,
        });
      for (let n = 0; n < added; n++)
        ops.push({
          at: at + i,
          next: next + j,
          before: null,
          after: newLines[j++],
        });
    }
  }
}

/**
 * Source operations at zero-based base and incoming line numbers, including line endings
 *
 * @param {string} before Common source
 * @param {string} after Edited source
 * @returns {Object[]}
 */
export function lineEdits(before, after) {
  const ops = [];
  if (before !== after) align(ops, lines(before), lines(after), 0, 0, 0);
  return ops;
}

/**
 * Apply disjoint syntax edits to one original line
 *
 * @param {string} source Original line
 * @param {Object[]} patches Replacements in ascending source order
 * @returns {string|undefined} Patched line when the ranges are disjoint
 */
export function patchLine(source, patches) {
  let text = "";
  let cursor = 0;
  for (const { start, end, value } of patches) {
    if (start < cursor || end > source.length) return;
    text += source.slice(cursor, start) + value;
    cursor = end;
  }
  return text + source.slice(cursor);
}

// A draft can already include some of the changes on a chained line.
// Verify the parser's ranges against the entire draft line before using them.
function mergeTokens(original, existing, mine, choices) {
  const patches = new Map();
  const project = () =>
    patchLine(
      original,
      [...patches.values()].sort((a, b) => a.start - b.start),
    );
  for (const patch of mine) patches.set(patch.start, patch);
  const ambiguous =
    existing !== original && existing !== null && project() !== existing;
  if (existing === original || ambiguous) patches.clear();
  for (const { op } of choices) patches.set(op.patch.start, op.patch);
  const value = project();
  return {
    value: value ?? existing,
    ambiguous: ambiguous || value === undefined,
  };
}

/**
 * Project selected operations onto a draft
 *
 * The same walk also locates the precise draft line for each source button,
 * even after earlier decisions.
 *
 * @param {string} base Common source
 * @param {string} draft Current editable text
 * @param {Object[]} proposals All incoming line operations in source order
 * @param {Object[]} chosen Operations still to display or apply
 * @param {Object[]} [human] Changes from the same base in the editable draft
 * @returns {{text: string, rows: Object[]}}
 */
export function reviewLines(base, draft, proposals, chosen, human = []) {
  const draftTokens = Map.groupBy(
    human.filter((change) => change.op?.patch),
    (change) => change.op.at,
  );
  const pending = new Map(chosen.map((c) => [c.id, c]));
  const inserted = new Map();
  const replaced = new Map();
  for (const op of lineEdits(base, draft)) {
    if (op.before !== null) replaced.set(op.at, op.after);
    else {
      if (!inserted.has(op.at)) inserted.set(op.at, []);
      inserted.get(op.at).push(op.after);
    }
  }
  const byLine = Map.groupBy(proposals, (p) => p.op.at);
  const original = lines(base);
  const result = [];
  const rows = [];
  let fromLine = 0;
  const emit = (existing, choices = []) => {
    const op = choices[0]?.op;
    const { value, ambiguous } = op?.patch
      ? mergeTokens(
          op.before,
          existing,
          (draftTokens.get(op.at) ?? []).map((c) => c.op.patch),
          choices,
        )
      : { value: op ? op.after : existing };
    if (value !== existing)
      rows.push({
        fromLine,
        removedCount: existing === null ? 0 : 1,
        addedLines: value === null ? [] : [value.replace(/\r?\n$/, "")],
        choices,
        ambiguous,
      });
    if (existing !== null) fromLine++;
    if (value !== null) {
      // Appending to an unterminated file still needs a line separator,
      // including when the preceding newline-only edit wasn't selected.
      if (result.length && !result.at(-1).endsWith("\n"))
        result.push(base.includes("\r\n") ? "\r\n" : "\n");
      result.push(value);
    }
  };
  for (let at = 0; at <= original.length; at++) {
    const extra = inserted.get(at) ?? [];
    let cursor = 0;
    const replacements = [];
    for (const proposal of byLine.get(at) ?? []) {
      const choice = pending.get(proposal.id);
      if (proposal.op.before !== null) {
        if (choice) replacements.push(choice);
        continue;
      }
      // A previously accepted insertion anchors the rest of the block.
      // Consume each occurrence once, including identical parallel arrows.
      const match = extra.indexOf(proposal.op.after, cursor);
      if (match >= 0) {
        while (cursor <= match) emit(extra[cursor++]);
      } else if (choice) emit(null, [choice]);
    }
    while (cursor < extra.length) emit(extra[cursor++]);
    if (at < original.length)
      emit(replaced.has(at) ? replaced.get(at) : original[at], replacements);
  }
  return { text: result.join(""), rows };
}
