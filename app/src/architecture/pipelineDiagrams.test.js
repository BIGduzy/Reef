// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as pipelineModule from "../pipeline";

// docs/ is at the repository root, one level above the app.
const FLOWS = new URL("../../../docs/architecture/flows/", import.meta.url);
const pipelines = Object.fromEntries(
  Object.entries(pipelineModule).filter(([, value]) => Array.isArray(value)),
);

/**
 * Steps of a pipeline as drawn in its flowchart
 *
 * Reads the node IDs inside `subgraph <name>` in order. A node named after another pipeline
 * stands for that pipeline's steps.
 *
 * @param {string} name Name of the pipeline
 * @returns {string[]} Step names in order
 */
function stepsInDiagram(name) {
  const text = readFileSync(new URL(`${name}.mmd`, FLOWS), "utf8");
  const block = text.match(
    new RegExp(`subgraph ${name}\\b[^\\n]*\\n([\\s\\S]*?)\\n\\s*end\\b`),
  );
  if (!block) throw new Error(`flows/${name}.mmd has no "subgraph ${name}"`);

  return block[1]
    .split("\n")
    .map((line) => line.match(/^\s*([A-Za-z_]\w*)\s*[[({]/)?.[1])
    .filter(Boolean)
    .flatMap((id) =>
      id !== name && id in pipelines ? stepsInDiagram(id) : [id],
    );
}

describe("pipeline flowcharts", () => {
  it.each(Object.keys(pipelines))("%s matches its flowchart", (name) => {
    expect(stepsInDiagram(name)).toEqual(
      pipelines[name].map((step) => step.name),
    );
  });
});
