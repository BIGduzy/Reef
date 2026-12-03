// State diagrams read with Mermaid's parser and written back, with the examples of Mermaid's state
// diagram documentation.
import { beforeAll, describe, expect, it } from "vitest";
import { loadMermaid, parse, serialize } from "./index";

let mermaid;
beforeAll(async () => {
  mermaid = await loadMermaid();
});

const read = async (source) => {
  const result = await parse(source, mermaid);
  expect(result.error).toBe(null);
  return result.graphModel;
};

/**
 * What a state diagram means, without how its text writes it
 *
 * @param {Object} graph Graph model of the state diagram
 * @returns {Object}
 */
function meaning(graph) {
  const node = (n) =>
    [
      n.id,
      n.label,
      n.type,
      n.parent ?? "",
      n.className ?? "",
      n.classes ?? "",
      JSON.stringify(n.ownStyle),
      n.position ?? "",
    ].join(" | ");
  const subgraph = (s) =>
    [
      s.id,
      s.label,
      s.parent ?? "",
      s.direction ?? "",
      s.isRegion ? "region" : "",
    ].join(" | ");
  const edge = (e) => [e.source, e.target, e.label ?? ""].join(" | ");
  return {
    nodes: graph.nodes.map(node).toSorted(),
    subgraphs: graph.subgraphs.map(subgraph).toSorted(),
    edges: graph.edges.map(edge).toSorted(),
    classDefs: graph.classDefs,
    direction: graph.direction,
    accTitle: graph.accTitle,
    accDescr: graph.accDescr,
  };
}

const EXAMPLES = {
  "a simple sample": `---
title: Simple sample
---
stateDiagram-v2
    [*] --> Still
    Still --> [*]

    Still --> Moving
    Moving --> Still
    Moving --> Crash
    Crash --> [*]
`,
  "the older header": `stateDiagram
    [*] --> Still
    Still --> [*]

    Still --> Moving
    Moving --> Still
    Moving --> Crash
    Crash --> [*]
`,
  "a composite with its own start": `stateDiagram-v2
  [*] --> Draft
  Draft --> Submitted : submit
  state Review {
    [*] --> Screening
    Screening --> Decision
  }
  Submitted --> Review
  Review --> Published : approved
  Review --> Draft : rejected
  Published --> [*]
`,
  "a front matter configuration": `---
config:
  theme: default
  look: classic
  layout: dagre
---
stateDiagram-v2
  [*] --> Draft
  Draft --> Submitted : submit
  state Review {
    [*] --> Screening
    Screening --> Decision
  }
  Submitted --> Review
  Review --> Published : approved
  Review --> Draft : rejected
  Published --> [*]
`,
  "a state": `stateDiagram-v2
    stateId
`,
  "a state description with as": `stateDiagram-v2
    state "This is a state description" as s2
`,
  "a state description with a colon": `stateDiagram-v2
    s2 : This is a state description
`,
  "a transition": `stateDiagram-v2
    s1 --> s2
`,
  "a transition with a label": `stateDiagram-v2
    s1 --> s2: A transition
`,
  "a start and end": `stateDiagram-v2
    [*] --> s1
    s1 --> [*]
`,
  "composite states": `stateDiagram-v2
    [*] --> First
    state First {
        [*] --> second
        second --> [*]
    }

    [*] --> NamedComposite
    NamedComposite: Another Composite
    state NamedComposite {
        [*] --> namedSimple
        namedSimple --> [*]
        namedSimple: Another simple
    }
`,
  "nested composite states": `stateDiagram-v2
    [*] --> First

    state First {
        [*] --> Second

        state Second {
            [*] --> second
            second --> Third

            state Third {
                [*] --> third
                third --> [*]
            }
        }
    }
`,
  "transitions between composite states": `stateDiagram-v2
    [*] --> First
    First --> Second
    First --> Third

    state First {
        [*] --> fir
        fir --> [*]
    }
    state Second {
        [*] --> sec
        sec --> [*]
    }
    state Third {
        [*] --> thi
        thi --> [*]
    }
`,
  "a choice": `stateDiagram-v2
    state if_state <<choice>>
    [*] --> IsPositive
    IsPositive --> if_state
    if_state --> False: if n < 0
    if_state --> True : if n >= 0
`,
  "forks and joins": `   stateDiagram-v2
    state fork_state <<fork>>
      [*] --> fork_state
      fork_state --> State2
      fork_state --> State3

      state join_state <<join>>
      State2 --> join_state
      State3 --> join_state
      join_state --> State4
      State4 --> [*]
`,
  notes: `    stateDiagram-v2
        State1: The state with a note
        note right of State1
            Important information! You can write
            notes.
        end note
        State1 --> State2
        note left of State2 : This is the note to the left.
`,
  concurrency: `stateDiagram-v2
    [*] --> Active

    state Active {
        [*] --> NumLockOff
        NumLockOff --> NumLockOn : EvNumLockPressed
        NumLockOn --> NumLockOff : EvNumLockPressed
        --
        [*] --> CapsLockOff
        CapsLockOff --> CapsLockOn : EvCapsLockPressed
        CapsLockOn --> CapsLockOff : EvCapsLockPressed
        --
        [*] --> ScrollLockOff
        ScrollLockOff --> ScrollLockOn : EvScrollLockPressed
        ScrollLockOn --> ScrollLockOff : EvScrollLockPressed
    }
`,
  directions: `stateDiagram
    direction LR
    [*] --> A
    A --> B
    B --> C
    state B {
      direction LR
      a --> b
    }
    B --> D
`,
  comments: `stateDiagram-v2
    [*] --> Still
    Still --> [*]
%% this is a comment
    Still --> Moving
    Moving --> Still %% another comment
    Moving --> Crash
    Crash --> [*]
`,
  classes: `   stateDiagram
   direction TB

   accTitle: This is the accessible title
   accDescr: This is an accessible description

   classDef notMoving fill:white
   classDef movement font-style:italic
   classDef badBadEvent fill:#f00,color:white,font-weight:bold,stroke-width:2px,stroke:yellow

   [*]--> Still
   Still --> [*]
   Still --> Moving
   Moving --> Still
   Moving --> Crash
   Crash --> [*]

   class Still notMoving
   class Moving, Crash movement
   class Crash badBadEvent
   class end badBadEvent
`,
  "classes written on states": `stateDiagram
   direction TB

   accTitle: This is the accessible title
   accDescr: This is an accessible description

   classDef notMoving fill:white
   classDef movement font-style:italic;
   classDef badBadEvent fill:#f00,color:white,font-weight:bold,stroke-width:2px,stroke:yellow

   [*] --> Still:::notMoving
   Still --> [*]
   Still --> Moving:::movement
   Moving --> Still
   Moving --> Crash:::movement
   Crash:::badBadEvent --> [*]
`,
  "a state with spaces": `stateDiagram
    classDef yourState font-style:italic,font-weight:bold,fill:white

    yswsii: Your state with spaces in it
    [*] --> yswsii:::yourState
    [*] --> SomeOtherState
    SomeOtherState --> YetAnotherState
    yswsii --> YetAnotherState
    YetAnotherState --> [*]
`,
};

describe("state diagrams from Mermaid's documentation", () => {
  for (const [name, source] of Object.entries(EXAMPLES)) {
    it(`reads and writes back ${name} with the same meaning`, async () => {
      const graph = await read(source);
      const text = serialize("State diagram", graph, source);
      const again = await read(text);
      expect(meaning(again)).toEqual(meaning(graph));
      expect(serialize("State diagram", again, text)).toBe(text);
    });
  }
});

describe("reading a state diagram", () => {
  const NESTED = `stateDiagram-v2
    state C {
        [*] --> inner:::warm
        inner: Inner label
        inner: second line
        state ch <<choice>>
        inner --> ch
        class inner hot
        style inner fill:#f00
        note right of inner : hi
    }
    classDef warm fill:#f96
`;

  it("reads the labels, kinds, classes and styles of states inside composite states", async () => {
    const graph = await read(NESTED);
    const byId = new Map(graph.nodes.map((n) => [n.id, n]));
    expect(byId.get("inner")).toMatchObject({
      label: "Inner label\nsecond line",
      parent: "C",
      className: "warm",
      classes: "hot",
      ownStyle: { fill: "#f00" },
    });
    expect(byId.get("ch")).toMatchObject({ type: "Choice", parent: "C" });
    expect(byId.get("C_start")).toMatchObject({ type: "Start", parent: "C" });
    expect(byId.get("inner__note")).toMatchObject({
      label: "hi",
      attachedTo: "inner",
      parent: "C",
    });
  });

  it("writes back the states inside composite states with the same meaning", async () => {
    const graph = await read(NESTED);
    const text = serialize("State diagram", graph, NESTED);
    expect(meaning(await read(text))).toEqual(meaning(graph));
  });

  it("gives each concurrent region of a composite state its own start", async () => {
    const graph = await read(EXAMPLES.concurrency);
    expect(graph.subgraphs.map((s) => s.id)).toEqual([
      "Active",
      "Active__region1",
      "Active__region2",
      "Active__region3",
    ]);
    expect(
      graph.nodes.filter((n) => n.type === "Start").map((n) => n.parent),
    ).toEqual([null, "Active__region1", "Active__region2", "Active__region3"]);
  });

  it("keeps a state's label with quotes and colons, and a transition label with a colon", async () => {
    const source = `stateDiagram-v2
    a : Say "hi" (now): yes
    a --> b : x: y
`;
    const graph = await read(source);
    const text = serialize("State diagram", graph, source);
    const again = await read(text);
    expect(again.nodes.find((n) => n.id === "a").label).toBe(
      'Say "hi" (now): yes',
    );
    expect(again.edges[0].label).toBe("x: y");
  });

  it("writes a transition into a composite state's insides after the composite state", async () => {
    const source = `stateDiagram-v2
    state C {
        inner
    }
    A --> inner
`;
    const graph = await read(source);
    const text = serialize("State diagram", graph, source);
    expect((await read(text)).nodes.find((n) => n.id === "inner").parent).toBe(
      "C",
    );
  });
});
