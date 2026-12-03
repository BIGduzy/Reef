import { HEADERS, statementKey, writeWithKept } from "./keptSource";
import {
  CLASS_NODE_TYPE,
  INTERFACE_NODE_TYPE,
  isPlainClassName,
  NOTE_LINK,
  NOTE_NODE_TYPE,
} from "../classDiagram";

// Mermaid's marker of each relation, as written at the left end and at the right end of the line.
// Relations without a marker have none.
const MARKERS = {
  inheritance: ["<|", "|>"],
  realization: ["<|", "|>"],
  composition: ["*", "*"],
  aggregation: ["o", "o"],
  association: ["<", ">"],
  dependency: ["<", ">"],
  lollipop: ["()", "()"],
};

// Relations drawn with a dashed line.
const DASHED = new Set(["realization", "dependency", "dashedLink"]);

/**
 * Name a class is written by, in backticks when it isn't a plain id
 *
 * @param {string} id Id of the class
 * @returns {string}
 */
function writtenId(id) {
  return isPlainClassName(id) ? id : `\`${id}\``;
}

/**
 * Line with the key of what it declares, so a comment above it can be written back above it
 *
 * @param {string} text Line to write
 * @returns {{text: string, key: string|null}}
 */
function line(text) {
  return { text, key: statementKey(text) };
}

/**
 * Text of a note with its lines broken by \n, the way Mermaid's examples write notes
 *
 * @param {string} text Text of the note
 * @returns {string}
 */
function noteText(text) {
  return text.replace(/\n/g, "\\n").replace(/"/g, "#quot;");
}

/**
 * Label of a relation as written after its colon, where a colon or semicolon would end it
 *
 * @param {string} text Label
 * @returns {string}
 */
function relationLabel(text) {
  return text
    .replace(/\n/g, "<br>")
    .replace(/[:;]/g, (c) => `#${c.charCodeAt(0)};`);
}

/**
 * Text with newlines as Mermaid line breaks and double quotes as entities
 *
 * @param {string} text Text to write
 * @returns {string}
 */
function quotable(text) {
  return text.replace(/\n/g, "<br>").replace(/"/g, "#quot;");
}

/**
 * Head of a class declaration, with its id, generic type, label and class
 *
 * @param {Object} node Class node
 * @returns {string}
 */
function classHead(node) {
  const generic = node.generic ? `~${node.generic}~` : "";
  const label =
    node.label && node.label !== node.id ? `["${quotable(node.label)}"]` : "";
  const className = node.className ? `:::${node.className}` : "";
  return `class ${writtenId(node.id)}${generic}${label}${className}`;
}

/**
 * Lines that declare a class, with its stereotypes and members in braces when it has any
 *
 * @param {Object} node Class node
 * @param {string} indent Indentation of the declaration
 * @returns {{text: string, key: string|null}[]}
 */
function classLines(node, indent) {
  const body = [
    ...(node.annotations ?? []).map((a) => `<<${a}>>`),
    ...(node.attributes ?? []),
    ...(node.methods ?? []),
  ];
  if (body.length === 0) return [line(`${indent}${classHead(node)}`)];
  return [
    line(`${indent}${classHead(node)} {`),
    ...body.map((text) => line(`${indent}    ${text}`)),
    { text: `${indent}}`, key: null },
  ];
}

/**
 * Line that declares a relation, with its multiplicities and label
 *
 * A relation is written with its target first when its text did, and else from source to target.
 * A relation with a source relation has a marker at both ends. A lollipop interface is written by
 * its name.
 *
 * @param {Object} edge Relation
 * @param {(id: string) => string} nameOf Name a node is written by
 * @returns {{text: string, key: string|null}}
 */
function relationLine(edge, nameOf) {
  const quoted = (multiplicity) =>
    multiplicity ? ` "${quotable(multiplicity)}"` : "";
  const lineText = DASHED.has(edge.relation) ? ".." : "--";
  const atTarget = MARKERS[edge.relation];
  const atSource = MARKERS[edge.sourceRelation];
  const targetFirst = edge.markerFirst === true;
  const [first, firstMultiplicity, second, secondMultiplicity] = targetFirst
    ? [
        edge.target,
        edge.targetMultiplicity,
        edge.source,
        edge.sourceMultiplicity,
      ]
    : [
        edge.source,
        edge.sourceMultiplicity,
        edge.target,
        edge.targetMultiplicity,
      ];
  const [firstMarker, secondMarker] = targetFirst
    ? [atTarget, atSource]
    : [atSource, atTarget];
  const arrow = `${firstMarker?.[0] ?? ""}${lineText}${secondMarker?.[1] ?? ""}`;
  const label = edge.label ? ` : ${relationLabel(edge.label)}` : "";
  return line(
    `    ${nameOf(first)}${quoted(firstMultiplicity)} ${arrow}${quoted(secondMultiplicity)} ${nameOf(second)}${label}`,
  );
}

/**
 * Line that declares a namespace, with its label when it isn't the last part of its name
 *
 * @param {Object} namespace Namespace
 * @returns {{text: string, key: string|null}}
 */
function namespaceLine(namespace) {
  const shortName = namespace.id.split(".").at(-1);
  const hasLabel =
    namespace.label &&
    namespace.label !== shortName &&
    namespace.label !== namespace.id;
  const label = hasLabel ? `["${quotable(namespace.label)}"]` : "";
  return line(`    namespace ${namespace.id}${label} {`);
}

/**
 * Serializes a class diagram graph model to Mermaid source text
 *
 * Writes the direction, then the namespaces with their classes and the classes outside them, then
 * the relations, then the notes, styles and the link, callback and click statements, then the
 * class definitions, with a blank line between sections. Every class is declared, with its
 * stereotypes and members when it has any.
 *
 * With the text the diagram had before, what its graph model doesn't hold is kept, the front matter
 * and anything else above the header, the header itself, and every comment, above what it was
 * above.
 *
 * @param {Object} graphModel Graph model of the class diagram
 * @param {string} [previousSource] Text the diagram had before (if any)
 * @returns {string}
 */
export function serializeClassDiagram(graphModel, previousSource = "") {
  const classes = graphModel.nodes.filter((n) => n.type === CLASS_NODE_TYPE);
  const interfaceNames = new Map(
    graphModel.nodes
      .filter((n) => n.type === INTERFACE_NODE_TYPE)
      .map((n) => [n.id, n.label]),
  );
  const nameOf = (id) => interfaceNames.get(id) ?? writtenId(id);
  const notes = graphModel.nodes.filter((n) => n.type === NOTE_NODE_TYPE);
  const inNamespace = (id) => classes.filter((n) => (n.parent ?? null) === id);
  // A namespace is written by its full dotted name, which brings back the namespaces around it, so
  // a namespace without classes of its own isn't written.
  const namespaces = (graphModel.subgraphs ?? []).filter(
    (namespace) => inNamespace(namespace.id).length > 0,
  );

  const head =
    graphModel.direction && graphModel.direction !== "TB"
      ? [line(`    direction ${graphModel.direction}`)]
      : [];
  const declarations = [
    ...namespaces.flatMap((namespace) => [
      namespaceLine(namespace),
      ...inNamespace(namespace.id).flatMap((node) =>
        classLines(node, "        "),
      ),
      { text: "    }", key: null },
    ]),
    ...inNamespace(null).flatMap((node) => classLines(node, "    ")),
  ];
  const relations = graphModel.edges
    .filter((e) => e.relation !== NOTE_LINK)
    .map((edge) => relationLine(edge, nameOf));
  const noteLines = notes.map((note) =>
    line(
      note.attachedTo
        ? `    note for ${writtenId(note.attachedTo)} "${noteText(note.label)}"`
        : `    note "${noteText(note.label)}"`,
    ),
  );
  const styles = classes
    .filter((node) => node.style && Object.keys(node.style).length > 0)
    .map((node) =>
      line(
        `    style ${writtenId(node.id)} ${Object.entries(node.style)
          .map(([key, value]) => `${key}:${value}`)
          .join(",")}`,
      ),
    );
  const interactions = classes.flatMap((node) =>
    (node.interactions ?? []).map(({ kind, rest }) =>
      line(`    ${kind} ${writtenId(node.id)} ${rest}`),
    ),
  );
  // Mermaid gives a class definition's style only to the classes that already have the class, so
  // the definitions come after the classes. It gives them in the order they are written, so the
  // default class comes first and a class's own class wins over it.
  const classDefLines = (graphModel.classDefs ?? [])
    .filter((c) => c.style)
    .toSorted((a, b) => (b.name === "default") - (a.name === "default"))
    .map((c) =>
      line(
        `    classDef ${c.name} ${Object.entries(c.style)
          .map(([key, value]) => `${key}:${value}`)
          .join(",")}`,
      ),
    );

  return writeWithKept(
    [
      head,
      declarations,
      relations,
      [...noteLines, ...styles, ...interactions],
      classDefLines,
    ],
    { previousSource, header: HEADERS.Class, defaultHeader: "classDiagram" },
  );
}
