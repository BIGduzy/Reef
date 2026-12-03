import { diffArrays } from "diff";

/**
 * Lines of two texts, marked as kept, added or removed
 *
 * Lines are compared one by one the way git diff does. Lines both texts share in the same order are
 * kept, and a removed line comes before the added lines that take its place.
 *
 * @param {string} baseText Text before the change
 * @param {string} incomingText Text after the change
 * @returns {{kind: "kept"|"added"|"removed", text: string}[]}
 */
export function diffLines(baseText, incomingText) {
  return diffArrays(splitLines(baseText), splitLines(incomingText)).flatMap(
    (part) => part.value.map((text) => ({ kind: partKind(part), text })),
  );
}

/**
 * Items of two lists, marked as kept, added or removed, compared the way diffLines compares lines
 *
 * @param {string[]} baseItems Items before the change
 * @param {string[]} incomingItems Items after the change
 * @returns {{kind: "kept"|"added"|"removed", text: string}[]}
 */
export function diffItems(baseItems, incomingItems) {
  return diffArrays(baseItems, incomingItems).flatMap((part) =>
    part.value.map((text) => ({ kind: partKind(part), text })),
  );
}

/**
 * Places where two texts differ, line by line the way git diff does
 *
 * Each hunk replaces a run of lines of the base text, which can be empty, with a run of lines of
 * the incoming text, which can be empty too. Lines are counted from 0, the way splitting the text
 * at every line break counts them.
 *
 * @param {string} baseText Text before the change
 * @param {string} incomingText Text after the change
 * @returns {{fromLine: number, removedCount: number, addedLines: string[]}[]}
 */
export function diffHunks(baseText, incomingText) {
  const hunks = [];
  let line = 0;
  let hunk = null;
  for (const part of diffArrays(
    baseText.split("\n"),
    incomingText.split("\n"),
  )) {
    if (!part.added && !part.removed) {
      hunk = null;
      line += part.count;
      continue;
    }
    if (!hunk) {
      hunk = { fromLine: line, removedCount: 0, addedLines: [] };
      hunks.push(hunk);
    }
    if (part.removed) {
      hunk.removedCount += part.count;
      line += part.count;
    } else {
      hunk.addedLines.push(...part.value);
    }
  }
  return hunks;
}

/**
 * Whether a part of a diff was kept, added or removed
 *
 * @param {Object} part Part of a diff from jsdiff
 * @returns {"kept"|"added"|"removed"}
 */
function partKind(part) {
  if (part.added) return "added";
  if (part.removed) return "removed";
  return "kept";
}

/**
 * Lines of a text, without the empty line after a final line break
 *
 * @param {string} text Text to split
 * @returns {string[]}
 */
function splitLines(text) {
  if (!text) return [];
  const lines = text.split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines;
}
