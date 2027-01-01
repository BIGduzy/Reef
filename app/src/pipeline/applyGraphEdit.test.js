// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { useDiagramStore } from "../stores/diagramStore";
import { applyGraphEdit } from "./applyGraphEdit";
import { applySource } from "./applySource";

const TAB = "g.mmd";

// Stands in for Mermaid's parser. It reads node lines like "    Id[Label]" and edge lines like
// "    A --> B" from flowchart text, and fails on text that doesn't start with "flowchart".
async function parse(source) {
  if (!source.startsWith("flowchart"))
    return { type: null, graphModel: null, error: "not a flowchart" };
  const nodes = [...source.matchAll(/^ {4}(\w+)\[([^\]]*)\]$/gm)].map(
    ([, id, label]) => ({
      id,
      label,
      type: "Process",
      role: "Process",
      style: null,
      className: null,
    }),
  );
  const edges = [...source.matchAll(/^ {4}(\w+) --> (\w+)$/gm)].map(
    ([, s, t], i) => ({
      id: `L_${s}_${t}_${i}`,
      source: s,
      target: t,
      relation: "arrow",
      label: null,
    }),
  );
  return {
    type: "Flowchart",
    graphModel: { nodes, edges, classDefs: [] },
    error: null,
  };
}

const diagram = () => useDiagramStore.getState().diagrams[TAB];

beforeEach(async () => {
  useDiagramStore.setState({
    diagrams: {
      [TAB]: {
        source: "",
        type: null,
        graph: null,
        positioned: null,
        error: null,
        isSourcePending: false,
        status: "loading",
      },
    },
  });
  await applySource(
    TAB,
    "flowchart TD\n    A[Alpha]\n    B[Beta]\n\n    A --> B\n",
    { parse },
  );
});

describe("applyGraphEdit", () => {
  it("serializes the edited graph and commits it as a matched set", async () => {
    await applyGraphEdit(
      TAB,
      { kind: "setNodeLabel", node: "B", label: "Bravo" },
      { parse },
    );
    expect(diagram().source).toBe(
      "flowchart TD\n    A[Alpha]\n    B[Bravo]\n\n    A --> B\n",
    );
    expect(diagram().graph.nodes[1].label).toBe("Bravo");
    expect(diagram().positioned.nodes.map((n) => n.id)).toEqual(["A", "B"]);
    expect(diagram().error).toBe(null);
  });

  it("applies edits made right after each other one by one", async () => {
    await Promise.all([
      applyGraphEdit(
        TAB,
        { kind: "setNodeLabel", node: "A", label: "Ace" },
        { parse },
      ),
      applyGraphEdit(
        TAB,
        { kind: "setNodeLabel", node: "B", label: "Bravo" },
        { parse },
      ),
      applyGraphEdit(TAB, { kind: "deleteEdge", edge: "L_A_B_0" }, { parse }),
    ]);
    expect(diagram().source).toBe("flowchart TD\n    A[Ace]\n    B[Bravo]\n");
  });

  it("applies an edit after one that went wrong", async () => {
    await Promise.allSettled([
      applyGraphEdit(
        TAB,
        { kind: "setNodeLabel", node: "A", label: "Ace" },
        {
          parse: async () => {
            throw new Error("broken");
          },
        },
      ),
      applyGraphEdit(
        TAB,
        { kind: "setNodeLabel", node: "B", label: "Bravo" },
        { parse },
      ),
    ]);
    expect(diagram().graph.nodes.map((n) => n.label)).toEqual([
      "Alpha",
      "Bravo",
    ]);
  });

  it("keeps an edit when the one made right after it goes wrong", async () => {
    const broken = async () => {
      throw new Error("broken");
    };
    const refused = async () => ({ error: "nope" });
    for (const [label, wrongParse] of [
      ["Ace", broken],
      ["Ada", refused],
    ]) {
      await Promise.allSettled([
        applyGraphEdit(
          TAB,
          { kind: "setNodeLabel", node: "A", label },
          { parse },
        ),
        applyGraphEdit(
          TAB,
          { kind: "setNodeLabel", node: "B", label: "Bravo" },
          { parse: wrongParse },
        ),
      ]);
      expect(diagram().graph.nodes.map((n) => n.label)).toEqual([
        label,
        "Beta",
      ]);
      expect(diagram().positioned.nodes).toHaveLength(2);
    }
    expect(diagram().error).toMatchObject({ kind: "parse", message: "nope" });
  });

  it("drops edits that wait when newer text is applied", async () => {
    await Promise.all([
      applyGraphEdit(
        TAB,
        { kind: "setNodeLabel", node: "A", label: "Ace" },
        { parse },
      ),
      applyGraphEdit(
        TAB,
        { kind: "setNodeLabel", node: "B", label: "Bravo" },
        { parse },
      ),
      applySource(TAB, "flowchart TD\n    C[Typed]\n", { parse }),
    ]);
    expect(diagram().source).toBe("flowchart TD\n    C[Typed]\n");
  });

  it("on a parse error keeps the previous matched set", async () => {
    const before = diagram();
    await applyGraphEdit(
      TAB,
      { kind: "setNodeLabel", node: "B", label: "x" },
      { parse: async () => ({ error: "nope" }) },
    );
    expect(diagram()).toMatchObject({
      source: before.source,
      graph: before.graph,
      positioned: before.positioned,
    });
    expect(diagram().error).toMatchObject({ kind: "parse", message: "nope" });
  });

  it("D6: with committed text that does not parse, edits the last good graph and replaces that text", async () => {
    await applySource(TAB, "not a diagram", { parse });
    expect(diagram().error).toMatchObject({
      kind: "parse",
    });
    expect(diagram().text).toBe("not a diagram");
    await applyGraphEdit(
      TAB,
      { kind: "setNodeLabel", node: "A", label: "Ace" },
      { parse },
    );
    expect(diagram().error).toBe(null);
    expect(diagram().source).toBe(
      "flowchart TD\n    A[Ace]\n    B[Beta]\n\n    A --> B\n",
    );
  });

  it("D6: with text pending in the source panel, edits the committed graph and leaves the pending flag alone", async () => {
    useDiagramStore.getState().setSourcePending(TAB, true);
    await applyGraphEdit(
      TAB,
      { kind: "setNodeLabel", node: "A", label: "Ace" },
      { parse },
    );
    expect(diagram().graph.nodes[0].label).toBe("Ace");
    expect(diagram().isSourcePending).toBe(true);
  });
});
