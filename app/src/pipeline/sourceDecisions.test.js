import { expect, it } from "vitest";
import { patched } from "./documents";
import { mermaidBridge } from "./mermaidBridge";

// Exercise decisions on the authored text and parse the result back through
// the bridge, including syntax and comments that a graph cannot round-trip.
async function review(original, incoming) {
  const path = "diagram.mmd";
  const bridge = mermaidBridge(path);
  const base = { [path]: original };
  const from = { [path]: incoming };
  const proposals = await bridge.diff({ before: base, after: from });
  let into = base;
  return {
    proposals,
    async take(...changes) {
      into = patched(into, await bridge.apply({ base, from, into, changes }));
      expect(await bridge.validate({ files: into })).toEqual([]);
      return into[path];
    },
    async graph() {
      return (await bridge.graph({ files: into })).graph;
    },
  };
}

const BASE = `C4Deployment
    Person(user, "User")
    Deployment_Node(server, "Server", "Ubuntu") {
        Container(web, "Web", "React")
        Container(api, "API", "Java")
    }
    Rel(user, web, "Uses", "HTTP")
    Rel(web, api, "Calls")
`;
const INCOMING = BASE.replace('"Ubuntu"', '"Debian"')
  .replace('"API", "Java"', '"API", "Kotlin"')
  .replace('"HTTP"', '"HTTPS"');

it("accepts C4 technology changes independently on relations, elements and boundaries", async () => {
  const { proposals, take, graph } = await review(BASE, INCOMING);
  const [boundary, node, relation] = proposals;
  expect(await take(relation)).toBe(BASE.replace('"HTTP"', '"HTTPS"'));
  await take(node);
  expect(await take(boundary)).toBe(INCOMING);
  expect((await graph()).subgraphs[0].technology).toBe("Debian");
});
it("takes the C4 boundary and its references while keeping a separate comment out", async () => {
  const base = 'C4Context\n    Person(a, "A")\n    Person(b, "B")\n';
  const grouped = `C4Context
    Boundary(box, "Box") {
        Person(a, "A")
    }
    Person(b, "B")
    Rel(b, box, "Uses")
`;
  const { proposals, take, graph } = await review(
    base,
    grouped + "    %% later\n",
  );
  expect(await take(...proposals.slice(0, -1))).toBe(grouped);
  expect((await graph()).edges[0].target).toBe("box");
});

it("takes a class relation's multiplicities and markers independently of a parallel relation", async () => {
  const base = "classDiagram\n    A --> B\n    A --> B : retry\n";
  const changed = base.replace("A --> B", 'A "1" <--> "*" B');
  const { proposals, take, graph } = await review(
    base,
    changed.replace("retry", "stop"),
  );
  expect(await take(proposals[0])).toBe(changed);
  const { edges } = await graph();
  expect(edges[0]).toMatchObject({
    sourceMultiplicity: "1",
    targetMultiplicity: "*",
    sourceRelation: "association",
  });
  expect(edges[1].label).toBe("retry");
});

it("takes a node with its group, style and edge, then removes it without touching another edge", async () => {
  const base = "flowchart LR\n    A --> B\n";
  const group =
    "    subgraph g[Group]\n    D[New]:::hot\n    end\n    classDef hot fill:#f00\n    B --> D\n";
  const add = await review(base, base + group + "    %% later\n");
  expect(await add.take(...add.proposals.slice(0, -1))).toBe(base + group);
  const added = await add.graph();
  expect(added.nodes.find((n) => n.id === "D")).toMatchObject({
    parent: "g",
    className: "hot",
  });
  expect(added.edges.map((e) => e.target)).toEqual(["B", "D"]);
  const remove = await review(base + group, base);
  expect(await remove.take(...remove.proposals)).toBe(base);
  expect((await remove.graph()).edges.map((e) => e.target)).toEqual(["B"]);
});

const parallel = (...labels) =>
  "flowchart LR\n" +
  labels.map((label) => "    A -->|" + label + "| B\n").join("");
it.each([0, 1, 2])(
  "inserts and removes a parallel arrow at index %s without renumbering source choices",
  async (at) => {
    const base = parallel("one", "two");
    const items = ["one", "two"];
    items.splice(at, 0, "new");
    const incoming = parallel(...items);
    for (const [a, b] of [
      [base, incoming],
      [incoming, base],
    ]) {
      const tail = "    C[Other]\n";
      const { proposals, take, graph } = await review(
        a + tail,
        b + tail + "    %% later\n",
      );
      expect(await take(proposals[0])).toBe(b + tail);
      const { edges } = await graph();
      expect(new Set(edges.map((e) => e.id)).size).toBe(edges.length);
    }
  },
);

it("accepts two parallel arrows in reverse order and preserves authored order", async () => {
  const after = parallel("one", "x", "y");
  const { proposals, take } = await review(parallel("one"), after);
  expect(await take(proposals[1])).toBe(parallel("one", "y"));
  expect(await take(proposals[0])).toBe(after);
});
