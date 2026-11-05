// @vitest-environment node
import { describe, expect, it } from "vitest";
import { serializeFlowchart } from "./serializeFlowchart";

const node = (id, label, shape, extra = {}) => ({
  id,
  label,
  shape,
  role: null,
  style: null,
  className: null,
  ...extra,
});
const edge = (source, target, label = null) => ({
  id: `${source}-${target}`,
  source,
  target,
  relation: "arrow",
  label,
});

describe("serializeFlowchart", () => {
  it("writes classDefs, nodes and relations as sections in a fixed style", () => {
    const graph = {
      classDefs: [
        {
          name: "warm",
          style: { fill: "#ffe0b2", stroke: "#995200", color: "#3a2410" },
        },
      ],
      nodes: [
        node("Start", "Start", "stadium"),
        node("Check", "Check", "diamond", { className: "warm" }),
        node("Done", "Done", "stadium"),
      ],
      edges: [edge("Start", "Check"), edge("Check", "Done", "yes")],
    };
    expect(serializeFlowchart(graph)).toBe(`flowchart TD
    classDef warm fill:#ffe0b2,stroke:#995200,color:#3a2410

    Start([Start])
    Check{Check}:::warm
    Done([Done])

    Start --> Check
    Check -->|yes| Done
`);
  });

  it("skips an empty section instead of leaving a blank gap for it", () => {
    const graph = {
      classDefs: [],
      nodes: [node("Start", "Start", "stadium")],
      edges: [],
    };
    expect(serializeFlowchart(graph)).toBe(
      "flowchart TD\n    Start([Start])\n",
    );
  });
});
