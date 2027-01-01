import {
  BOUNDARIES_IN_ROW,
  SHAPES_IN_ROW,
  C4_BACK_RELATION,
  C4_BOUNDARIES,
  C4_NODE_TYPES,
  C4_RELATION_MACROS,
  c4KindOf,
  isC4Element,
  takesBoundaryType,
  takesTechnology,
} from "../c4";
import { HEADERS, writeWithKept } from "./keptSource";

// Indent of each level of the text.
const INDENT = "    ";

// Word that follows the type of an element for each kind of store, such as in SystemDb.
const STORE_SUFFIXES = { db: "Db", queue: "Queue" };

// Argument of UpdateElementStyle for each color.
const COLOR_ARGUMENTS = {
  fill: "bgColor",
  color: "fontColor",
  stroke: "borderColor",
};

/**
 * Text in quotes, written so Mermaid reads it back as the same characters
 *
 * Quotes, and what would be read as an entity or a line break, are written as numbered entities.
 *
 * @param {string} text Text to write
 * @returns {string}
 */
function quoted(text) {
  const escaped = String(text)
    .replace(
      /"|[#&](?=#?\w+;)|<(?=br\s*\/?>)/gi,
      (character) => `#${character.charCodeAt(0)};`,
    )
    .replace(/\n/g, "<br/>");
  return `"${escaped}"`;
}

/**
 * Text outside quotes, written so Mermaid reads it back as the same characters
 *
 * A semicolon would end the statement, and what looks like an entity would be read as one.
 *
 * @param {string} text Text to write, on one line
 * @returns {string}
 */
function unquoted(text) {
  return text.replace(
    /;|[#&](?=#?\w+;)/g,
    (character) => `#${character.charCodeAt(0)};`,
  );
}

/**
 * Alias as it is written, in quotes unless it is one plain word
 *
 * @param {string} id Id of an element or boundary
 * @returns {string}
 */
function alias(id) {
  return /^[\p{L}\p{N}_.-]+$/u.test(id) ? id : `"${id}"`;
}

/**
 * Written statement, without the empty arguments at its end
 *
 * @param {string} macro Macro of the statement
 * @param {string[]} aliases Aliases it starts with
 * @param {(string|null)[]} [texts] Arguments by position, with null for those without a value
 * @param {{name: string, value: string}[]} [named] Arguments by name
 * @returns {string}
 */
function statement(macro, aliases, texts = [], named = []) {
  const last = texts.findLastIndex((text) => text !== null);
  const args = [
    ...aliases.map(alias),
    ...texts.slice(0, last + 1).map((text) => quoted(text ?? "")),
    // An argument given by name can't be empty.
    ...named
      .filter(({ value }) => value !== "")
      .map(({ name, value }) => `$${name}=${quoted(value)}`),
  ];
  return `${macro}(${args.join(", ")})`;
}

/**
 * Arguments of a macro call, up to the first few of them
 *
 * @param {string} text Text after the opening parenthesis
 * @returns {string[]}
 */
function firstArguments(text) {
  return [...text.matchAll(/\s*(?:"([^"]*)"|([^,)]*))\s*(?:,|\)|$)/g)]
    .slice(0, 3)
    .map(([, inQuotes, bare = ""]) => inQuotes ?? bare.trim());
}

/**
 * What a line of a C4 diagram declares, so a comment above it can be written back above the same
 * thing
 *
 * @param {string} line Line of source text
 * @returns {string|null} Key such as `node:a`, `subgraph:b`, `edge:a->b` or `style:a`, or null for a
 * line that declares nothing
 */
export function c4StatementKey(line) {
  const [, word, rest] = line.trim().match(/^(\w+)\s*(.*)$/) ?? [];
  if (!word) return null;
  if (["title", "accTitle", "accDescr", "direction"].includes(word))
    return word;
  if (!rest.startsWith("(")) return null;
  const args = firstArguments(rest.slice(1));
  if (word === "UpdateLayoutConfig") return "layout";
  if (word === "UpdateElementStyle") return `style:${args[0]}`;
  if (word === "UpdateRelStyle") return `relationStyle:${args[0]}->${args[1]}`;
  if (word === "RelIndex") return `edge:${args[1]}->${args[2]}`;
  if (word in C4_RELATION_MACROS) return `edge:${args[0]}->${args[1]}`;
  if (word in C4_BOUNDARIES) return `subgraph:${args[0]}`;
  return `node:${args[0]}`;
}

/**
 * Written line with the key of what it declares
 *
 * @param {string} indent Indent of the line
 * @param {string} text Statement of the line
 * @returns {{text: string, key: string|null}}
 */
function line(indent, text) {
  return { text: `${indent}${text}`, key: c4StatementKey(text) };
}

/**
 * Statement of an element
 *
 * A node of another diagram type, whose text is about to become a C4 diagram, is a system.
 *
 * @param {Object} node Element
 * @returns {string}
 */
function elementStatement(node) {
  const { store, external, technology = null, named = [] } = node;
  const type = isC4Element(node) ? node.type : C4_NODE_TYPES.System;
  const macro = `${type}${STORE_SUFFIXES[store] ?? ""}${external ? "_Ext" : ""}`;
  const label = node.label ?? node.id;
  const description = node.description ?? null;
  return takesTechnology(type)
    ? statement(macro, [node.id], [label, technology, description], named)
    : statement(
        macro,
        [node.id],
        [label, description],
        [
          ...(technology ? [{ name: "techn", value: technology }] : []),
          ...named,
        ],
      );
}

/**
 * Statement a boundary's block starts with
 *
 * @param {Object} boundary Boundary or deployment node
 * @returns {string}
 */
function boundaryStatement(boundary) {
  const { id, technology = null, description = null, named = [] } = boundary;
  const macro = boundary.boundary ?? "Boundary";
  const label = boundary.label ?? id;
  if (C4_BOUNDARIES[macro].nodeKind)
    return statement(macro, [id], [label, technology, description], named);
  return statement(
    macro,
    [id],
    [label, takesBoundaryType(macro) ? technology : null],
    [...(description ? [{ name: "descr", value: description }] : []), ...named],
  );
}

/**
 * Macro a relation is written with, the one it had when that is still its kind
 *
 * @param {Object} edge Relation
 * @returns {string}
 */
function relationMacro(edge) {
  if (edge.macro) return edge.macro;
  if (edge.relation === C4_BACK_RELATION) return "Rel_Back";
  return edge.sourceRelation ? "BiRel" : "Rel";
}

/**
 * Statement of a relation
 *
 * @param {Object} edge Relation
 * @param {Object|null} style Text and line style to write in the statement itself (if any)
 * @returns {string}
 */
function relationStatement(edge, style) {
  const macro = relationMacro(edge);
  const texts = [
    // Mermaid leaves out a relation without a label.
    edge.label ?? "",
    edge.technology ?? null,
    edge.description ?? null,
  ];
  const named = [...(edge.named ?? []), ...styleArguments(style)];
  const ends = [edge.source, edge.target];
  return macro === "RelIndex"
    ? statement(macro, [edge.index ?? "1", ...ends], texts, named)
    : statement(macro, ends, texts, named);
}

/**
 * Named arguments of a style
 *
 * @param {Object|null} [style] Values by argument name (if any)
 * @returns {{name: string, value: string}[]}
 */
function styleArguments(style) {
  return Object.entries(style ?? {}).map(([name, value]) => ({
    name,
    value: String(value),
  }));
}

/**
 * Styles of the relations, as one statement for each pair of ends whose relations all have the same
 * style
 *
 * UpdateRelStyle counts for every relation between two ends. Relations of a pair with different
 * styles have theirs in their own statements.
 *
 * @param {Object[]} edges Relations
 * @returns {{shared: Object[], own: Set<Object>}} One relation of each pair that shares its style,
 * and the relations that write their own style
 */
function relationStyles(edges) {
  const pairs = Map.groupBy(edges, (e) => JSON.stringify([e.source, e.target]));
  const shared = [];
  const own = new Set();
  for (const pair of pairs.values()) {
    if (new Set(pair.map((e) => JSON.stringify(e.relationStyle))).size === 1) {
      if (pair[0].relationStyle) shared.push(pair[0]);
    } else pair.forEach((e) => own.add(e));
  }
  return { shared, own };
}

/**
 * Lines of the title, accessible title and description, and direction
 *
 * @param {Object} graphModel Graph model of the C4 diagram
 * @returns {{text: string, key: string|null}[]}
 */
function headLines({ textTitle, accTitle, accDescr, direction }) {
  const oneLine = (text) => text.replace(/\s*\n\s*/g, " ");
  return [
    ...(textTitle
      ? [line(INDENT, `title ${unquoted(oneLine(textTitle))}`)]
      : []),
    ...(accTitle ? [line(INDENT, `accTitle: ${oneLine(accTitle)}`)] : []),
    ...(accDescr
      ? accDescr.includes("\n")
        ? [
            line(INDENT, "accDescr {"),
            ...accDescr.split("\n").map((text) => ({
              text: `${INDENT}${INDENT}${text}`,
              key: null,
            })),
            { text: `${INDENT}}`, key: null },
          ]
        : [line(INDENT, `accDescr: ${accDescr}`)]
      : []),
    ...(direction ? [line(INDENT, `direction ${direction}`)] : []),
  ];
}

/**
 * Writes a graph model of a C4 diagram as Mermaid source text
 *
 * The title, accessible title and description, and direction come first. Then the elements and
 * the boundaries, each boundary with its own elements, boundaries and relations in a block, then
 * the other relations, and the styles and layout settings last. A relation is written in the
 * boundary it was written in, unless that would change the order of the steps of a dynamic diagram.
 *
 * Mermaid can't read a boundary or a diagram without statements, so an empty one gets a statement
 * that changes nothing.
 *
 * @param {Object} graphModel Graph model of the C4 diagram
 * @param {string} [previousSource] Text the diagram had before (if any)
 * @returns {string}
 */
export function serializeC4(graphModel, previousSource = "") {
  const { nodes = [], subgraphs = [], edges = [] } = graphModel;
  const c4Kind = c4KindOf(graphModel.c4Kind).kind;
  const boundaryIds = new Set(subgraphs.map((s) => s.id));
  const { shared, own } = relationStyles(edges);

  const linesOf = (keepScopes) => {
    const scopeOf = (edge) =>
      keepScopes && boundaryIds.has(edge.scope) ? edge.scope : null;
    const order = [];
    const relationLines = (scope, indent) =>
      edges
        .filter((e) => scopeOf(e) === scope)
        .map((edge) => {
          order.push(edge);
          return line(
            indent,
            relationStatement(edge, own.has(edge) ? edge.relationStyle : null),
          );
        });
    const itemLines = (scope, indent) => [
      ...nodes
        .filter((n) => (n.parent ?? null) === scope)
        .map((node) => line(indent, elementStatement(node))),
      ...subgraphs
        .filter((s) => (s.parent ?? null) === scope)
        .flatMap((s) => blockLines(s, indent)),
    ];
    const blockLines = (boundary, indent) => {
      const inner = indent + INDENT;
      const body = [
        ...(boundary.direction
          ? [{ text: `${inner}direction ${boundary.direction}`, key: null }]
          : []),
        ...itemLines(boundary.id, inner),
        ...relationLines(boundary.id, inner),
      ];
      const filler = {
        text: `${inner}${statement("UpdateElementStyle", [boundary.id])}`,
        key: null,
      };
      return [
        line(indent, `${boundaryStatement(boundary)} {`),
        ...(body.length > 0 ? body : [filler]),
        { text: `${indent}}`, key: null },
      ];
    };
    return {
      items: itemLines(null, INDENT),
      relations: relationLines(null, INDENT),
      isInOrder: order.every((edge, i) => edge === edges[i]),
    };
  };
  const scoped = linesOf(true);
  const { items, relations } =
    c4Kind === "C4Dynamic" && !scoped.isInOrder ? linesOf(false) : scoped;

  const elementStyles = [...nodes, ...subgraphs].flatMap((item) => {
    const named = [
      ...Object.entries(COLOR_ARGUMENTS)
        .filter(([key]) => item.ownStyle?.[key])
        .map(([key, name]) => ({ name, value: item.ownStyle[key] })),
      ...(item.namedStyle ?? []),
    ];
    return named.length > 0
      ? [
          line(
            INDENT,
            statement("UpdateElementStyle", [item.id], undefined, named),
          ),
        ]
      : [];
  });
  const relationStyleLines = shared.map((edge) =>
    line(
      INDENT,
      statement(
        "UpdateRelStyle",
        [edge.source, edge.target],
        undefined,
        styleArguments(edge.relationStyle),
      ),
    ),
  );
  const { shapesInRow = SHAPES_IN_ROW, boundariesInRow = BOUNDARIES_IN_ROW } =
    graphModel;
  // The settings Mermaid uses anyway are only written when the diagram would have no statements.
  const isEmpty = nodes.length === 0 && subgraphs.length === 0;
  const isSet =
    shapesInRow !== SHAPES_IN_ROW || boundariesInRow !== BOUNDARIES_IN_ROW;
  const layout =
    isSet || isEmpty
      ? [
          line(
            INDENT,
            `UpdateLayoutConfig($c4ShapeInRow="${shapesInRow}", $c4BoundaryInRow="${boundariesInRow}")`,
          ),
        ]
      : [];

  return writeWithKept(
    [
      headLines(graphModel),
      items,
      relations,
      [...elementStyles, ...relationStyleLines, ...layout],
    ],
    {
      previousSource,
      header: HEADERS.C4,
      defaultHeader: c4Kind,
      keyOf: c4StatementKey,
      rewriteHeader: (header) => header.replace(/^C4[A-Za-z]+/, c4Kind),
    },
  );
}
