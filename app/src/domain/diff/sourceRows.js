import { diffHunks } from "./textDiff";

// The bridge owns identity. Only translate unchanged base lines to their
// current positions, so earlier draft edits never appear as agent changes.
function draftLine(hunks, line, end = false) {
  let shift = 0;
  for (const h of hunks) {
    if (line < h.fromLine || (end && line === h.fromLine)) break;
    if (line < h.fromLine + h.removedCount)
      return h.fromLine + shift + (end ? h.addedLines.length : 0);
    shift += h.addedLines.length - h.removedCount;
  }
  return line + shift;
}

/**
 * Locate pending document proposals in the editable file. Multi-line
 * properties and moves remain one decision, even across several ranges.
 * @param {Object} review Document review
 * @param {string} file Open file
 * @param {string} draft Editor buffer
 * @returns {Object[]} Rows for the shared inline diff
 */
export function sourceRows(review, file, draft) {
  const hunks = diffHunks(review.base[file] ?? "", draft);
  const disk = (review.disk[file] ?? "").split(/\r?\n/);
  const size = draft.split("\n").length;
  const rows = new Map();
  for (const choice of review.changes) {
    if (choice.paths.length !== 1 || choice.paths[0] !== file) continue;
    if (choice.wholeFile || !choice.incomingSpans) continue;
    for (const [i, [start, end]] of choice.spans.entries()) {
      const [first, last] = choice.incomingSpans[i];
      const fromLine = Math.min(size, draftLine(hunks, start));
      const removedCount = Math.max(
        0,
        Math.min(size, draftLine(hunks, end, true)) - fromLine,
      );
      const key = [fromLine, removedCount, first, last].join();
      if (!rows.has(key))
        rows.set(key, {
          fromLine,
          removedCount,
          line: first + 1,
          addedLines: disk.slice(first, last),
          choices: [],
        });
      const row = rows.get(key);
      if (!row.choices.includes(choice)) row.choices.push(choice);
    }
  }
  return [...rows.values()].sort(
    (a, b) => a.fromLine - b.fromLine || a.line - b.line,
  );
}
