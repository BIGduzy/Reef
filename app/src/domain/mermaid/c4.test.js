// C4 diagrams read with Mermaid's parser and written back, with examples like those of Mermaid's C4
// documentation.
import { beforeAll, describe, expect, it } from "vitest";
import { loadMermaid, parse, serialize } from "./index";
import { c4StatementKey } from "./serializeC4";

let mermaid;
beforeAll(async () => {
  mermaid = await loadMermaid();
});

const read = async (source) => {
  const result = await parse(source, mermaid);
  expect(result.error).toBe(null);
  expect(result.type).toBe("C4");
  return result.graphModel;
};

/**
 * What a C4 diagram means, without the order of what its order doesn't matter for
 *
 * @param {Object} graph Graph model of the C4 diagram
 * @returns {Object}
 */
function meaning(graph) {
  const sorted = (items) => items.map((item) => JSON.stringify(item)).sort();
  return {
    ...graph,
    nodes: sorted(graph.nodes),
    subgraphs: sorted(graph.subgraphs),
    edges: sorted(graph.edges),
  };
}

const EXAMPLES = {
  context: `C4Context
    title System Context diagram for Internet Banking System
    Enterprise_Boundary(b0, "BankBoundary0") {
        Person(customerA, "Banking Customer A", "A customer of the bank, with personal bank accounts.")
        Person(customerB, "Banking Customer B")
        Person_Ext(customerC, "Banking Customer C", "desc")

        System(SystemAA, "Internet Banking System", "Allows customers to view information about their bank accounts, and make payments.")

        Enterprise_Boundary(b1, "BankBoundary") {
            SystemDb_Ext(SystemE, "Mainframe Banking System", "Stores all of the core banking information.")

            System_Boundary(b2, "BankBoundary2") {
                System(SystemA, "Banking System A")
                System(SystemB, "Banking System B", "A system of the bank.")
            }

            System_Ext(SystemC, "E-mail system", "The internal Microsoft Exchange e-mail system.")
            SystemDb(SystemD, "Banking System D Database", "A system of the bank.")

            Boundary(b3, "BankBoundary3", "boundary") {
                SystemQueue(SystemF, "Banking System F Queue", "A system of the bank.")
                SystemQueue_Ext(SystemG, "Banking System G Queue", "A system of the bank.")
            }
        }
    }

    BiRel(customerA, SystemAA, "Uses")
    BiRel(SystemAA, SystemE, "Uses")
    Rel(SystemAA, SystemC, "Sends e-mails", "SMTP")
    Rel(SystemC, customerA, "Sends e-mails to")

    UpdateElementStyle(customerA, $fontColor="red", $bgColor="grey", $borderColor="red")
    UpdateRelStyle(customerA, SystemAA, $textColor="blue", $lineColor="blue", $offsetX="5")
    UpdateRelStyle(SystemC, customerA, $textColor="red", $lineColor="red", $offsetX="-50", $offsetY="20")
    UpdateLayoutConfig($c4ShapeInRow="3", $c4BoundaryInRow="1")
`,
  container: `C4Container
    title Container diagram for Internet Banking System
    System_Ext(email_system, "E-Mail System", "The internal Microsoft Exchange system", $tags="v1.0")
    Person(customer, Customer, "A customer of the bank", $tags="v1.0")

    Container_Boundary(c1, "Internet Banking") {
        Container(spa, "Single-Page App", "JavaScript, Angular", "Provides all the banking functionality")
        Container_Ext(mobile_app, "Mobile App", "C#, Xamarin", "Provides a limited subset")
        ContainerDb(database, "Database", "SQL Database", "Stores user registration information")
        ContainerDb_Ext(backend_api, "API Application", "Java, Docker Container", "Provides functionality via API")
        ContainerQueue(events, "Events", "Kafka")
    }

    Rel(customer, spa, "Uses", "HTTPS")
    Rel_Back(database, backend_api, "Reads from and writes to", "sync, JDBC")
    Rel_U(backend_api, email_system, "Sends e-mails using", "sync, SMTP")
    Rel_R(spa, backend_api, "Uses", "async, JSON/HTTPS", "Every call")
`,
  component: `C4Component
    title Component diagram for Internet Banking System - API Application
    Container(spa, "Single Page Application", "javascript and angular", "Provides the functionality")
    Container_Boundary(api, "API Application") {
        Component(sign, "Sign In Controller", "MVC Rest Controller", "Allows users to sign in", $sprite="users")
        ComponentDb(cache, "Cache", "Redis", $link="https://example.com")
        ComponentQueue_Ext(jobs, "Jobs")
        Rel(sign, cache, "Uses")
    }
    Rel(spa, sign, "Uses", "JSON/HTTPS")
`,
  dynamic: `C4Dynamic
    title Dynamic diagram for Internet Banking System - API Application
    ContainerDb(c4, "Database", "Relational Database Schema", "Stores user registration information")
    Container(c1, "Single-Page Application", "JavaScript and Angular", "Provides all of the functionality")
    Container_Boundary(b, "API Application") {
        Component(c3, "Security Component", "Spring Bean", "Provides functionality")
        Component(c2, "Sign In Controller", "Spring MVC Rest Controller", "Allows users to sign in")
    }
    RelIndex(1, c1, c2, "Submits credentials to", "JSON/HTTPS")
    Rel(c2, c3, "Calls isAuthenticated() on")
    Rel(c3, c4, "select * from users where username = ?", "JDBC")
    UpdateRelStyle(c1, c2, $textColor="red", $offsetY="-40")
`,
  deployment: `C4Deployment
    title Deployment Diagram for Internet Banking System - Live
    direction LR
    Deployment_Node(mob, "Customer's mobile device", "Apple iOS or Android") {
        Container(mobile, "Mobile App", "Xamarin", "Provides a limited subset")
    }
    Deployment_Node(plc, "Big Bank plc", "Big Bank plc data center") {
        direction TB
        Deployment_Node(dn, "bigbank-api*** x8", "Ubuntu 16.04 LTS", "Many of them") {
            Node(apache, "Apache Tomcat") {
                Container(api, "API Application", "Java and Spring MVC", "Provides functionality")
            }
        }
        Node_L(db1, "bigbank-db01", "Ubuntu") {
            ContainerDb(db, "Database", "Oracle 12c")
        }
        Node_R(db2, "bigbank-db02") {
            ContainerDb(replica, "Database")
        }
    }
    Rel(mobile, api, "Makes API calls to", "json/HTTPS")
    Rel_D(db, replica, "Replicates data to")
    UpdateElementStyle(plc, $bgColor="#eeeeee")
`,
};

describe("examples", () => {
  it.each(Object.entries(EXAMPLES))(
    "writes the %s diagram back with the same meaning",
    async (_, source) => {
      const graph = await read(source);
      const written = serialize("C4", graph, source);
      const reread = await read(written);
      expect(meaning(reread)).toEqual(meaning(graph));
      expect(serialize("C4", reread, written)).toBe(written);
    },
  );

  it("changes nothing in a text that is written the way Reef writes it", async () => {
    const source = `C4Container
    title Shop

    Person(user, "User", "Buys things")
    System_Boundary(shop, "Shop") {
        Container(web, "Web", "React", "Shows products")
        ContainerDb(db, "Database", "Postgres")
    }

    Rel(user, web, "Uses", "HTTPS")
    BiRel(web, db, "Reads and writes")

    UpdateElementStyle(web, $bgColor="#ff0000")
`;
    expect(serialize("C4", await read(source), source)).toBe(source);
  });
});

describe("elements", () => {
  it("reads the type, store, technology, description and boundary of an element", async () => {
    const { nodes } = await read(EXAMPLES.container);
    expect(nodes.find((n) => n.id === "backend_api")).toMatchObject({
      label: "API Application",
      type: "Container",
      store: "db",
      external: true,
      technology: "Java, Docker Container",
      description: "Provides functionality via API",
      parent: "c1",
    });
    expect(nodes.find((n) => n.id === "email_system")).toMatchObject({
      type: "System",
      store: null,
      external: true,
      technology: null,
      named: [{ name: "tags", value: "v1.0" }],
    });
  });

  it("gives an element with only a background color a text color that reads well", async () => {
    const { nodes } = await read(
      'C4Context\n    System(a, "A")\n    UpdateElementStyle(a, $bgColor="#ffffff")\n',
    );
    expect(nodes[0].ownStyle).toEqual({ fill: "#ffffff" });
    expect(nodes[0].style.color).toMatch(/^#[0-9a-f]{6}$/);
  });

  it.each([
    'Quotes "inside" the label',
    "Two\nlines",
    "C# and 50% (or more), ok; #35; &amp; #quot;",
    "a <br> written out & more",
    "back\\slash\\",
    "",
    "`**bold**`",
    "{ } ) ( $name=",
  ])("writes the text %j so Mermaid reads it back the same", async (text) => {
    const graph = await read(
      'C4Container\n    Container(a, "A", "B", "C")\n    Rel(a, a, "D", "E")\n',
    );
    const [node] = graph.nodes;
    const edited = {
      ...graph,
      nodes: [{ ...node, label: text, technology: text, description: text }],
      edges: [{ ...graph.edges[0], label: text, technology: text }],
    };
    const reread = await read(serialize("C4", edited));
    expect(reread.nodes[0]).toMatchObject({
      label: text,
      technology: text || null,
      description: text || null,
    });
    expect(reread.edges[0]).toMatchObject({
      label: text || null,
      technology: text || null,
    });
  });

  it("writes an alias that isn't one plain word in quotes", async () => {
    const source = 'C4Context\n    System("my system", "A")\n';
    const graph = await read(source);
    expect(graph.nodes[0].id).toBe("my system");
    expect(serialize("C4", graph, source)).toContain(
      'System("my system", "A")',
    );
  });
});

describe("boundaries", () => {
  it("reads nested boundaries with their kind, technology and description", async () => {
    const { subgraphs } = await read(EXAMPLES.deployment);
    expect(subgraphs.find((s) => s.id === "dn")).toMatchObject({
      label: "bigbank-api*** x8",
      parent: "plc",
      boundary: "Deployment_Node",
      technology: "Ubuntu 16.04 LTS",
      description: "Many of them",
    });
    expect(subgraphs.find((s) => s.id === "apache")).toMatchObject({
      parent: "dn",
      boundary: "Node",
      technology: null,
    });
    expect(subgraphs.find((s) => s.id === "plc").direction).toBe("TB");
  });

  it("writes an empty boundary so Mermaid can read it", async () => {
    const source =
      'C4Context\n    System_Boundary(b, "B") {\n        System(a, "A")\n    }\n';
    const graph = await read(source);
    const written = serialize("C4", { ...graph, nodes: [] }, source);
    const reread = await read(written);
    expect(reread.subgraphs).toEqual(graph.subgraphs);
    expect(reread.nodes).toEqual([]);
    const filled = serialize("C4", { ...reread, nodes: graph.nodes }, written);
    expect(filled).toBe(source);
  });

  it("gives a boundary with the alias of an element an id of its own", async () => {
    const source = `C4Context
    System_Boundary(a, "Boundary") {
        System(a, "System")
        System(b, "Other")
    }
    Rel(b, a, "Uses")
`;
    const graph = await read(source);
    expect(graph.subgraphs[0].id).not.toBe("a");
    expect(graph.nodes.map((n) => n.parent)).toEqual([
      graph.subgraphs[0].id,
      graph.subgraphs[0].id,
    ]);
    expect(graph.edges[0].target).toBe("a");
    expect(meaning(await read(serialize("C4", graph, source)))).toEqual(
      meaning(graph),
    );
  });

  it("puts a boundary that is opened again inside itself at the top", async () => {
    const { subgraphs } = await read(`C4Context
    Boundary(a, "A") {
        Boundary(b, "B") {
            Boundary(a, "A") {
                System(s, "S")
            }
        }
    }
`);
    const parents = new Map(subgraphs.map((s) => [s.id, s.parent]));
    for (const id of parents.keys()) {
      let depth = 0;
      for (let at = id; at; at = parents.get(at))
        expect(depth++).toBeLessThan(5);
    }
  });
});

describe("relations", () => {
  it("reads the direction and technology of each kind of relation", async () => {
    const { edges } = await read(EXAMPLES.container);
    expect(edges.map((e) => [e.macro, e.relation, e.sourceRelation])).toEqual([
      ["Rel", "c4Relation", null],
      ["Rel_Back", "c4BackRelation", "c4Relation"],
      ["Rel_U", "c4Relation", null],
      ["Rel_R", "c4Relation", null],
    ]);
    expect(edges[3]).toMatchObject({
      label: "Uses",
      technology: "async, JSON/HTTPS",
      description: "Every call",
    });
  });

  it("keeps the order of the steps of a dynamic diagram", async () => {
    const source = `C4Dynamic
    System(a, "A")
    Rel(a, b, "First")
    Boundary(x, "X") {
        System(b, "B")
        Rel(b, a, "Second")
    }
    Rel(a, b, "Third")
`;
    const graph = await read(source);
    expect(graph.edges.map((e) => [e.step, e.label])).toEqual([
      [1, "First"],
      [2, "Second"],
      [3, "Third"],
    ]);
    const reread = await read(serialize("C4", graph, source));
    expect(reread.edges.map((e) => e.label)).toEqual([
      "First",
      "Second",
      "Third",
    ]);
  });

  it("keeps the styles of relations between the same two ends apart", async () => {
    const source = `C4Context
    System(a, "A")
    System(b, "B")
    Rel(a, b, "One")
    UpdateRelStyle(a, b, $lineColor="red")
    Rel(a, b, "Two")
`;
    const graph = await read(source);
    expect(graph.edges.map((e) => e.relationStyle)).toEqual([
      { lineColor: "red" },
      null,
    ]);
    expect(await read(serialize("C4", graph, source))).toEqual(graph);
  });
});

describe("the rest of the text", () => {
  it("keeps comments with what they are above, and the front matter", async () => {
    const source = `---
config:
  theme: forest
---
%% About the diagram
C4Context
    %% The user
    Person(user, "User")
    %% The boundary
    System_Boundary(b, "B") {
        %% The system
        System(s, "S")
    }

    %% The relation
    Rel(user, s, "Uses")

    %% The color
    UpdateElementStyle(s, $bgColor="#ff0000")
    %% The end
`;
    expect(serialize("C4", await read(source), source)).toBe(source);
  });

  it("writes the kind of diagram the graph has", async () => {
    const source = EXAMPLES.context;
    const written = serialize(
      "C4",
      { ...(await read(source)), c4Kind: "C4Container" },
      source,
    );
    expect((await read(written)).c4Kind).toBe("C4Container");
  });

  it("writes a diagram without elements so Mermaid can read it", async () => {
    const source = 'C4Context\n    System(a, "A")\n';
    const written = serialize("C4", { ...(await read(source)), nodes: [] });
    expect((await read(written)).nodes).toEqual([]);
  });

  it("shows the title of the text before that of the front matter, and writes only its own", async () => {
    const source =
      '---\ntitle: Front\n---\nC4Context\n    title Inside\n\n    System(a, "A")\n';
    const graph = await read(source);
    expect(graph.title).toBe("Inside");
    expect(serialize("C4", graph, source)).toBe(source);
    const front = source.replace("    title Inside\n\n", "");
    const frontGraph = await read(front);
    expect(frontGraph.title).toBe("Front");
    expect(serialize("C4", frontGraph, front)).toBe(front);
  });

  it("keeps the accessible title and description", async () => {
    const source =
      'C4Context\n    accTitle: Short\n    accDescr: Longer\n\n    System(a, "A")\n';
    expect(serialize("C4", await read(source), source)).toBe(source);
  });
});

it("writes a graph of another diagram type as systems and boundaries", async () => {
  const flowchart = await parse(
    "flowchart TD\n    subgraph S\n        A --> B\n    end\n",
    mermaid,
  );
  const { nodes, subgraphs } = await read(
    serialize("C4", flowchart.graphModel),
  );
  expect(nodes.map((n) => [n.id, n.type, n.parent])).toEqual(
    expect.arrayContaining([
      ["A", "System", "S"],
      ["B", "System", "S"],
    ]),
  );
  expect(subgraphs[0].boundary).toBe("Boundary");
});

describe("c4StatementKey", () => {
  it.each([
    ['Person(a, "A")', "node:a"],
    ['System("b c", "A")', "node:b c"],
    ['Deployment_Node(n, "N") {', "subgraph:n"],
    ['RelIndex(1, a, b, "X")', "edge:a->b"],
    ['Rel(a, b, "X")', "edge:a->b"],
    ['UpdateRelStyle(a, b, $lineColor="red")', "relationStyle:a->b"],
    ["title Something", "title"],
    ["}", null],
  ])("knows %s by what it declares", (text, key) => {
    expect(c4StatementKey(text)).toBe(key);
  });
});
