import { beforeAll, describe, expect, it } from "vitest";
import { layoutFields } from "../layout";
import { loadMermaid, parse } from "../mermaid";
import { diffGraphs } from "./index";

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
  it("are laid out the way the changed diagram is", async () => {
    const config =
      '    UpdateLayoutConfig($c4ShapeInRow="3", $c4BoundaryInRow="1")\n';
    const incoming = await read(INCOMING + config);
    const { graph } = diffGraphs(await read(BASE), incoming);
    expect(layoutFields(graph)).toEqual(layoutFields(incoming));
    expect(graph.shapesInRow).toBe(3);
  });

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
});
