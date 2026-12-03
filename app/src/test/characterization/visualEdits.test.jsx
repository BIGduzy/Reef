// Tests for visual edits and how they change the source text.
import { beforeEach, describe, expect, it } from "vitest";
import {
  addDiagram,
  applyEdit,
  commitSource,
  readDiagram,
  waitForStartup,
} from "../harness";

const TAB = "edits.mmd";
const BASE = `flowchart TD
    classDef Warn fill:#ffcc00,stroke:#997a00,color:#000000

    Start([Begin])
    Step[Do it]:::Warn
    Check{Ok?}
    Done([End])

    Start --> Step
    Step --> Check
    Check -->|yes| Done
`;

const node = (tab, id) => readDiagram(tab).graph.nodes.find((n) => n.id === id);
const edge = (tab, source, target) =>
  readDiagram(tab).graph.edges.find(
    (e) => e.source === source && e.target === target,
  );

beforeEach(async () => {
  await waitForStartup();
  await addDiagram(TAB, BASE);
});

describe("node edits", () => {
  it("roles come from the node type and incoming relations", () => {
    expect(node(TAB, "Start").role).toBe("Start");
    expect(node(TAB, "Step").role).toBe("Process");
    expect(node(TAB, "Check").role).toBe("Decision");
    expect(node(TAB, "Done").role).toBe("End");
  });

  it("setNodeType changes the node type through the text", async () => {
    await applyEdit(TAB, {
      kind: "setNodeType",
      node: "Step",
      type: "Decision",
    });
    expect(readDiagram(TAB).source).toContain("    Step{Do it}:::Warn");
    expect(node(TAB, "Step").type).toBe("Decision");
  });

  it("setNodeClass assigns a class and null clears it", async () => {
    await applyEdit(TAB, {
      kind: "setNodeClass",
      node: "Check",
      className: "Warn",
    });
    expect(node(TAB, "Check").className).toBe("Warn");
    await applyEdit(TAB, {
      kind: "setNodeClass",
      node: "Check",
      className: null,
    });
    expect(node(TAB, "Check").className).toBe(null);
    expect(readDiagram(TAB).source).toContain("    Check{Ok?}\n");
  });

  it("deleteNode removes the node and every relation touching it", async () => {
    await applyEdit(TAB, { kind: "deleteNode", node: "Check" });
    const { graph } = readDiagram(TAB);
    expect(graph.nodes.map((n) => n.id)).toEqual(["Start", "Step", "Done"]);
    expect(graph.edges.map((e) => `${e.source}>${e.target}`)).toEqual([
      "Start>Step",
    ]);
  });

  it("setNodeLabel renames the node", async () => {
    await applyEdit(TAB, {
      kind: "setNodeLabel",
      node: "Step",
      label: "Do it now",
    });
    expect(node(TAB, "Step").label).toBe("Do it now");
  });
});

describe("relation edits", () => {
  it("addEdge adds an arrow relation without a label, id EdgeN", async () => {
    await applyEdit(TAB, { kind: "addEdge", source: "Step", target: "Done" });
    const added = edge(TAB, "Step", "Done");
    expect(added).toMatchObject({ relation: "arrow", label: null });
    expect(readDiagram(TAB).source).toContain("    Step --> Done\n");
  });

  it('addNodeFrom adds a "New step" process node and a relation to it', async () => {
    await applyEdit(TAB, { kind: "addNodeFrom", source: "Check" });
    const added = readDiagram(TAB).graph.nodes.at(-1);
    expect(added).toMatchObject({
      id: "Node5",
      label: "New step",
      type: "Process",
      role: "Process",
    });
    expect(edge(TAB, "Check", "Node5")).toMatchObject({
      relation: "arrow",
      label: null,
    });
  });

  it("setEdgeEndpoints moves a relation", async () => {
    const id = edge(TAB, "Step", "Check").id;
    await applyEdit(TAB, {
      kind: "setEdgeEndpoints",
      edge: id,
      source: "Step",
      target: "Done",
    });
    expect(edge(TAB, "Step", "Check")).toBeUndefined();
    expect(edge(TAB, "Step", "Done")).toBeTruthy();
  });

  it("setEdgeRelation and deleteEdge", async () => {
    const id = edge(TAB, "Step", "Check").id;
    await applyEdit(TAB, {
      kind: "setEdgeRelation",
      edge: id,
      relation: "dotted",
    });
    expect(readDiagram(TAB).source).toContain("    Step -.-> Check\n");
    expect(edge(TAB, "Step", "Check").relation).toBe("dotted");

    const again = edge(TAB, "Step", "Check").id;
    await applyEdit(TAB, { kind: "deleteEdge", edge: again });
    expect(edge(TAB, "Step", "Check")).toBeUndefined();
  });

  it("setEdgeLabel sets a label and null removes it", async () => {
    const id = edge(TAB, "Step", "Check").id;
    await applyEdit(TAB, { kind: "setEdgeLabel", edge: id, label: "next" });
    expect(edge(TAB, "Step", "Check").label).toBe("next");
    const again = edge(TAB, "Step", "Check").id;
    await applyEdit(TAB, { kind: "setEdgeLabel", edge: again, label: null });
    expect(edge(TAB, "Step", "Check").label).toBe(null);
  });
});

describe("class edits", () => {
  it("addClass adds ClassN with the new-class style", async () => {
    const name = await applyEdit(TAB, { kind: "addClass" });
    expect(name).toBe("Class2");
    expect(readDiagram(TAB).graph.classDefs.at(-1)).toEqual({
      name: "Class2",
      style: { fill: "#dbe9ff", stroke: "#838c99", color: "#0b2436" },
    });
  });

  it("setClassStyle derives the border from the fill (darkened ×0.6)", async () => {
    await applyEdit(TAB, {
      kind: "setClassStyle",
      name: "Warn",
      fill: "#ff0000",
      color: "#ffffff",
    });
    expect(readDiagram(TAB).graph.classDefs[0]).toEqual({
      name: "Warn",
      style: { fill: "#ff0000", stroke: "#990000", color: "#ffffff" },
    });
  });

  it("renameClass renames the class and every node using it", async () => {
    await applyEdit(TAB, { kind: "renameClass", from: "Warn", to: "Alert" });
    expect(readDiagram(TAB).graph.classDefs.map((c) => c.name)).toEqual([
      "Alert",
    ]);
    expect(node(TAB, "Step").className).toBe("Alert");
  });

  it("deleteClass removes the class and clears it from nodes", async () => {
    await applyEdit(TAB, { kind: "deleteClass", name: "Warn" });
    expect(readDiagram(TAB).graph.classDefs).toEqual([]);
    expect(node(TAB, "Step").className).toBe(null);
  });
});

describe("text round trip", () => {
  it("a visual edit rewrites the source in the fixed format and parses it again", async () => {
    await applyEdit(TAB, {
      kind: "setNodeLabel",
      node: "Done",
      label: "All [done]",
    });
    expect(readDiagram(TAB).source).toBe(`flowchart TD
    classDef Warn fill:#ffcc00,stroke:#997a00,color:#000000

    Start([Begin])
    Step[Do it]:::Warn
    Check{Ok?}
    Done(["All [done]"])

    Start --> Step
    Step --> Check
    Check -->|yes| Done
`);
    expect(node(TAB, "Done").label).toBe("All [done]");
    expect(readDiagram(TAB).error).toBe(null);
  });

  it("a visual edit while the committed text does not parse works on the last good graph and replaces the invalid text", async () => {
    await commitSource(TAB, "flowchart TD\n    Start([Begin]) -->");
    expect(readDiagram(TAB).error).not.toBe(null);
    expect(readDiagram(TAB).source).toBe(
      "flowchart TD\n    Start([Begin]) -->",
    );

    await applyEdit(TAB, {
      kind: "setNodeLabel",
      node: "Step",
      label: "Changed",
    });
    expect(readDiagram(TAB).error).toBe(null);
    expect(readDiagram(TAB).source).toContain("    Step[Changed]:::Warn");
    expect(readDiagram(TAB).source).not.toContain("Start([Begin]) -->\n");
  });
});

describe("subgraphs and line breaks", () => {
  it("a visual edit keeps subgraphs and line breaks in the source", async () => {
    await addDiagram(
      "boxes.mmd",
      "flowchart TD\n    subgraph outer [Outer box]\n        a[A<br/>two]\n    end\n    b[B]\n    a --> b\n",
    );
    expect(node("boxes.mmd", "a").label).toBe("A\ntwo");
    await applyEdit("boxes.mmd", {
      kind: "setNodeLabel",
      node: "b",
      label: "Bee",
    });
    expect(readDiagram("boxes.mmd").source).toBe(`flowchart TD
    b[Bee]
    subgraph outer [Outer box]
        a[A<br/>two]
    end

    a --> b
`);
    expect(readDiagram("boxes.mmd").graph.subgraphs).toEqual([
      {
        id: "outer",
        label: "Outer box",
        parent: null,
        direction: null,
        style: null,
        className: null,
      },
    ]);
  });
});

describe("what a visual edit keeps of the text", () => {
  it("keeps the front matter, the header and the comments", async () => {
    await commitSource(
      TAB,
      `---
title: Edits
---
%% What does this show?
flowchart LR
    %% Where it begins
    Start([Begin]) --> Step[Do it]
%% Notes at the end
`,
    );
    await applyEdit(TAB, {
      kind: "setNodeLabel",
      node: "Step",
      label: "Do more",
    });
    const { source } = readDiagram(TAB);
    expect(
      source.startsWith(
        "---\ntitle: Edits\n---\n%% What does this show?\nflowchart LR\n",
      ),
    ).toBe(true);
    expect(source).toContain("    Step[Do more]");
    expect(source).toContain("    %% Where it begins\n    Start --> Step");
    expect(source.endsWith("%% Notes at the end\n")).toBe(true);
  });
});

describe("empty labels", () => {
  it("a node renamed to a blank label stays valid and keeps an empty label", async () => {
    await applyEdit(TAB, { kind: "setNodeLabel", node: "Step", label: " " });
    expect(readDiagram(TAB).error).toBe(null);
    expect(readDiagram(TAB).source).toContain('    Step[" "]:::Warn');
    expect(node(TAB, "Step").label).toBe("");
    await applyEdit(TAB, {
      kind: "setNodeType",
      node: "Step",
      type: "Decision",
    });
    expect(readDiagram(TAB).error).toBe(null);
    expect(readDiagram(TAB).source).toContain('    Step{" "}:::Warn');
  });
});
