import { expect, it } from "vitest";
import { sourceRows } from "./sourceRows";

const file = "map.txt";
const choice = (spans, incomingSpans) => ({
  paths: [file],
  spans,
  incomingSpans,
});

it("shows only pending proposals, shifted by independent edits and decisions", () => {
  const title = choice([[1, 2]], [[1, 2]]);
  const review = {
    base: { [file]: "map\r\nOld title\r\nend\r\n" },
    disk: { [file]: "map\r\nNew title\r\nfooter\r\nend\r\n" },
    changes: [title, { ...title, paths: ["other.txt"] }],
  };
  expect(
    sourceRows(review, file, "note\r\nmap\r\nOld title\r\nfooter\r\nend\r\n"),
  ).toEqual([
    {
      fromLine: 2,
      removedCount: 1,
      addedLines: ["New title"],
      choices: [title],
      line: 2,
    },
  ]);
});

it("keeps a move together and a separate multiline property independent", () => {
  const move = choice(
    [
      [0, 1],
      [3, 3],
    ],
    [
      [0, 0],
      [3, 4],
    ],
  );
  const property = choice([[1, 2]], [[0, 2]]);
  const review = {
    base: { [file]: "note\ntitle\nmodel" },
    disk: { [file]: "first\nsecond\nmodel\nnote" },
    changes: [property, move],
  };
  const rows = sourceRows(review, file, review.base[file]);
  expect(
    rows.map((r) => [r.fromLine, r.removedCount, r.addedLines, r.choices]),
  ).toEqual([
    [0, 1, [], [move]],
    [1, 1, ["first", "second"], [property]],
    [3, 0, ["note"], [move]],
  ]);
});

it("leaves whole-file repairs in the change list", () => {
  const review = {
    base: {},
    disk: {},
    changes: [{ ...choice([[0, 1]], [[0, 1]]), wholeFile: true }],
  };
  expect(sourceRows(review, file, "invalid")).toEqual([]);
});
