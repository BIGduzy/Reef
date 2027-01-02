// @vitest-environment node
import { describe, expect, it } from "vitest";
import { diffGraphs, EMPTY_GRAPH } from "./index";

const node = (id, fields = {}) => ({
  id,
  label: id,
  type: "Process",
  className: null,
  parent: null,
  style: null,
  ...fields,
});
const edge = (id, source, target, fields = {}) => ({
  id,
  source,
  target,
  relation: "arrow",
  label: null,
  ...fields,
});
const graph = (fields) => ({ ...EMPTY_GRAPH, ...fields });

describe("relations between the same two nodes", () => {
  // Relations from A to B with these labels, with ids that count them as the parsers do.
  const parallel = (...relations) =>
    graph({
      nodes: [node("A"), node("B")],
      edges: relations.map((relation, i) => {
        const [label, type = "arrow"] = relation.split(" ");
        return edge(`L_A_B_${i}`, "A", "B", { label, relation: type });
      }),
    });
  const marked = ({ graph: merged, marks }) =>
    merged.edges
      .filter((e) => marks.edges.has(e.id))
      .map((e) => `${marks.edges.get(e.id)} ${e.label}`);
  it.each([
    ["first", ["new", "one", "two"]],
    ["in the middle", ["one", "new", "two"]],
    ["last", ["one", "two", "new"]],
  ])("one added %s is marked on its own", (_, relations) => {
    const current = parallel("one", "two");
    const incoming = parallel(...relations);
    const diff = diffGraphs(current, incoming);
    expect(marked(diff)).toEqual(["added new"]);
  });
  it("distinguishes a removal from the surviving parallel arrows", () => {
    const diff = diffGraphs(
      parallel("one", "two", "three"),
      parallel("two", "three"),
    );
    expect(marked(diff)).toEqual(["removed one"]);
  });
  it("one that changed is matched by its label before its place", () => {
    const current = parallel("one", "two");
    const incoming = parallel("new", "one dotted", "two");
    const diff = diffGraphs(current, incoming);
    expect(marked(diff)).toEqual(["added new", "changed one"]);
  });
  it("one with a new label is a change of the one it replaces", () => {
    const diff = diffGraphs(parallel("one", "two"), parallel("new", "two"));
    expect(marked(diff)).toEqual(["changed new"]);
    expect(diff.before.edges.get("L_A_B_0").label).toBe("one");
  });
});
