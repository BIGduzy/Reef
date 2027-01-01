import { beforeAll, describe, expect, it } from "vitest";
import { loadMermaid, parse, serialize } from "../mermaid";
import { diffGraphs, takeChange } from "./index";

let mermaid;
beforeAll(async () => {
  mermaid = await loadMermaid();
});

const read = async (source) => {
  const { error, graphModel } = await parse(source, mermaid);
  expect(error).toBe(null);
  return graphModel;
};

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

describe("changes of a C4 diagram", () => {
  it("marks what has another technology", async () => {
    const { marks, parts } = diffGraphs(await read(BASE), await read(INCOMING));
    expect([...marks.nodes]).toEqual([["api", "changed"]]);
    expect(parts.nodes.get("api")).toMatchObject({
      details: true,
      label: false,
    });
    expect([...marks.edges]).toEqual([["Rel_user_web_0", "changed"]]);
    expect([...marks.subgraphs]).toEqual([["server", "changed"]]);
  });

  it("takes each change on its own, up to the incoming diagram", async () => {
    const incoming = await read(INCOMING);
    let graph = takeChange(await read(BASE), incoming, {
      kind: "edge",
      id: "Rel_user_web_0",
    });
    expect(serialize("C4", graph)).toContain('Rel(user, web, "Uses", "HTTPS")');
    graph = takeChange(graph, incoming, { kind: "node", id: "api" });
    graph = takeChange(graph, incoming, { kind: "subgraph", id: "server" });
    expect(await read(serialize("C4", graph))).toEqual(incoming);
  });
});

it("takes the multiplicities and the other end of a changed class relation", async () => {
  const base = await read("classDiagram\n    A --> B\n");
  const incoming = await read('classDiagram\n    A "1" <--> "*" B\n');
  const [edge] = incoming.edges;
  const taken = takeChange(base, incoming, { kind: "edge", id: edge.id });
  expect(taken.edges[0]).toMatchObject({
    sourceMultiplicity: "1",
    targetMultiplicity: "*",
    sourceRelation: "association",
  });
});
