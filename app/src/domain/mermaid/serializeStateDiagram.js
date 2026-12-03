import { NOTE_LINK, NOTE_NODE_TYPE } from "../classDiagram";
import { STATE_NODE_TYPES } from "../stateDiagram";
import { encodeEntities } from "./entities";
import { HEADERS, statementKey, writeWithKept } from "./keptSource";

// Indent of each level of the text.
const INDENT = "    ";

// Word each kind of pseudo state is declared with.
const STEREOTYPES = {
  [STATE_NODE_TYPES.Choice]: "choice",
  [STATE_NODE_TYPES.Fork]: "fork",
  [STATE_NODE_TYPES.Join]: "join",
};

/**
 * Written line with the key of what it declares
 *
 * @param {string} indent Indent of the line
 * @param {string} text Statement of the line
 * @returns {{text: string, key: string|null}}
 */
function line(indent, text) {
  return { text: `${indent}${text}`, key: statementKey(text) };
}

/**
 * Text that can follow a colon, on one line
 *
 * @param {string} text Text to write
 * @returns {string}
 */
function lineText(text) {
  return encodeEntities(text.replace(/\n/g, "<br>"), ";");
}

/**
 * Style declarations, split by commas
 *
 * @param {Object} style Style properties and their values
 * @returns {string}
 */
function declarations(style) {
  return Object.entries(style)
    .map(([key, value]) => `${key}:${value}`)
    .join(",");
}

/**
 * Whether a node is a start or end, written as [*]
 *
 * @param {Object} [node] Node of the diagram
 * @returns {boolean}
 */
function isPseudoEnd(node) {
  return (
    node?.type === STATE_NODE_TYPES.Start || node?.type === STATE_NODE_TYPES.End
  );
}

/**
 * Scopes a node or subgraph is in, from the diagram itself to its own scope
 *
 * @param {string|null} scope Scope of the node or subgraph
 * @param {Map<string, Object>} subgraphs Subgraphs by id
 * @returns {(string|null)[]}
 */
function scopeChain(scope, subgraphs) {
  const chain = [];
  for (let s = scope; s; s = subgraphs.get(s)?.parent ?? null) chain.unshift(s);
  return [null, ...chain];
}

/**
 * Writes a graph model of a state diagram as Mermaid source text
 *
 * The direction and accessible title and description come first. Then each scope, the diagram, a
 * composite state or a region, writes its states, then its transitions, then its composite states
 * as blocks, then the transitions into the insides of those, then its notes. A state is declared in its own scope when no transition there names
 * it, so it stays in that scope. A transition is written in the innermost scope that has both its
 * ends. The class definitions, classes and styles come last.
 *
 * @param {Object} graphModel Graph model of the state diagram
 * @param {string} [previousSource] Text the diagram had before (if any)
 * @returns {string}
 */
export function serializeStateDiagram(graphModel, previousSource = "") {
  const nodes = graphModel.nodes ?? [];
  const subgraphs = new Map((graphModel.subgraphs ?? []).map((s) => [s.id, s]));
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const scopeOf = (id) =>
    nodeById.get(id)?.parent ?? subgraphs.get(id)?.parent ?? null;
  const ref = (id) => (isPseudoEnd(nodeById.get(id)) ? "[*]" : id);

  // Innermost scope both ends of a transition are in, a composite state itself counting as inside
  // its parent.
  const edgeScope = (edge) => {
    const a = scopeChain(scopeOf(edge.source), subgraphs);
    const b = scopeChain(scopeOf(edge.target), subgraphs);
    let i = 0;
    while (i + 1 < a.length && i + 1 < b.length && a[i + 1] === b[i + 1]) i++;
    return a[i];
  };
  const transitions = (graphModel.edges ?? []).filter(
    (e) => e.relation !== NOTE_LINK,
  );
  const transitionsIn = new Map();
  for (const edge of transitions) {
    const scope = edgeScope(edge);
    transitionsIn.set(scope, [...(transitionsIn.get(scope) ?? []), edge]);
  }
  const notes = nodes.filter((n) => n.type === NOTE_NODE_TYPE && n.attachedTo);

  const scopeLines = (scope, indent) => {
    const edges = transitionsIn.get(scope) ?? [];
    const named = new Set(edges.flatMap((e) => [e.source, e.target]));
    const states = nodes.filter(
      (n) =>
        (n.parent ?? null) === scope &&
        n.type !== NOTE_NODE_TYPE &&
        !isPseudoEnd(n),
    );
    const declarations = states.flatMap((node) => {
      if (STEREOTYPES[node.type])
        return [line(indent, `state ${node.id} <<${STEREOTYPES[node.type]}>>`)];
      const label = node.label ?? node.id;
      if (label && label !== node.id)
        return label
          .split("\n")
          .map((text) => line(indent, `${node.id} : ${lineText(text)}`));
      return named.has(node.id) ? [] : [line(indent, node.id)];
    });
    const composites = [...subgraphs.values()]
      .filter((s) => (s.parent ?? null) === scope && !s.isRegion)
      .flatMap((s) => compositeLines(s, indent));
    const transitionLine = (edge) => {
      const text = `${ref(edge.source)} --> ${ref(edge.target)}`;
      return line(
        indent,
        edge.label ? `${text} : ${lineText(edge.label)}` : text,
      );
    };
    // A transition into a composite state's insides comes after the composite state, so what it
    // names is first written inside.
    const isLocal = (edge) =>
      scopeOf(edge.source) === scope && scopeOf(edge.target) === scope;
    const noteLines = notes
      .filter((note) => scopeOf(note.attachedTo) === scope)
      .flatMap((note) => {
        const position = note.position ?? "right of";
        const head = `note ${position} ${note.attachedTo}`;
        if (!note.label.includes("\n"))
          return [line(indent, `${head} : ${lineText(note.label)}`)];
        return [
          line(indent, head),
          ...note.label
            .split("\n")
            .map((text) => ({ text: `${indent}${INDENT}${text}`, key: null })),
          { text: `${indent}end note`, key: null },
        ];
      });
    return [
      ...declarations,
      ...edges.filter(isLocal).map(transitionLine),
      ...composites,
      ...edges.filter((edge) => !isLocal(edge)).map(transitionLine),
      ...noteLines,
    ];
  };

  const compositeLines = (composite, indent) => {
    const inner = indent + INDENT;
    const label = composite.label ?? composite.id;
    const head =
      label && label !== composite.id
        ? `state "${encodeEntities(label.replace(/\n/g, "<br>"))}" as ${composite.id} {`
        : `state ${composite.id} {`;
    const regions = [...subgraphs.values()].filter(
      (s) => s.parent === composite.id && s.isRegion,
    );
    const body =
      regions.length === 0
        ? scopeLines(composite.id, inner)
        : regions.flatMap((region, i) => [
            ...(i > 0 ? [{ text: `${inner}--`, key: null }] : []),
            ...scopeLines(region.id, inner),
          ]);
    return [
      line(indent, head),
      ...(composite.direction
        ? [{ text: `${inner}direction ${composite.direction}`, key: null }]
        : []),
      ...body,
      { text: `${indent}}`, key: null },
    ];
  };

  const head = [
    ...(graphModel.direction
      ? [{ text: `${INDENT}direction ${graphModel.direction}`, key: null }]
      : []),
    ...(graphModel.accTitle
      ? [line(INDENT, `accTitle: ${graphModel.accTitle}`)]
      : []),
    ...(graphModel.accDescr
      ? graphModel.accDescr.includes("\n")
        ? [
            line(INDENT, "accDescr {"),
            ...graphModel.accDescr.split("\n").map((text) => ({
              text: `${INDENT}${INDENT}${text}`,
              key: null,
            })),
            { text: `${INDENT}}`, key: null },
          ]
        : [line(INDENT, `accDescr: ${graphModel.accDescr}`)]
      : []),
  ];
  const classDefLines = (graphModel.classDefs ?? [])
    .filter((c) => c.style && Object.keys(c.style).length > 0)
    .map((c) => line(INDENT, `classDef ${c.name} ${declarations(c.style)}`));
  const styled = [...nodes, ...subgraphs.values()];
  const byClass = new Map();
  for (const item of styled)
    for (const name of [item.className, ...(item.classes?.split(" ") ?? [])])
      if (name) byClass.set(name, [...(byClass.get(name) ?? []), item.id]);
  const classLines = [...byClass].map(([name, ids]) =>
    line(INDENT, `class ${ids.join(",")} ${name}`),
  );
  const styleLines = styled
    .filter((item) => item.ownStyle && Object.keys(item.ownStyle).length > 0)
    .map((item) =>
      line(INDENT, `style ${item.id} ${declarations(item.ownStyle)}`),
    );

  return writeWithKept(
    [
      head,
      scopeLines(null, INDENT),
      [...classDefLines, ...classLines, ...styleLines],
    ],
    {
      previousSource,
      header: HEADERS["State diagram"],
      defaultHeader: "stateDiagram-v2",
    },
  );
}
