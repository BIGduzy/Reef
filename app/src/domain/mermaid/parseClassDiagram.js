import {
  CLASS_NODE_TYPE,
  INTERFACE_NODE_TYPE,
  NOTE_LINK,
  NOTE_NODE_TYPE,
} from "../classDiagram";
import { decodeEntities } from "./entities";

// Mermaid's relation end markers, by the number its class parser gives them.
const MARKERS = {
  0: "aggregation",
  1: "extension",
  2: "composition",
  3: "arrow",
  4: "lollipop",
};

/**
 * Relation of a class diagram edge, from its marker and its line
 *
 * Inheritance and realization have the same marker and differ only by the dashed line, and so do
 * association and dependency, and link and dashed link.
 *
 * @param {string|null} marker Marker at the end of the relation (if any)
 * @param {boolean} isDashed Whether the line is dashed
 * @returns {string}
 */
function classRelation(marker, isDashed) {
  if (marker === "aggregation") return "aggregation";
  if (marker === "composition") return "composition";
  if (marker === "lollipop") return "lollipop";
  if (marker === "extension") return isDashed ? "realization" : "inheritance";
  if (marker === "arrow") return isDashed ? "dependency" : "association";
  return isDashed ? "dashedLink" : "link";
}

/**
 * Text Mermaid gives for something that isn't there, read as nothing
 *
 * @param {string} [text] Text from Mermaid's parser
 * @returns {string|null}
 */
function present(text) {
  return text && text !== "none" ? text : null;
}

/**
 * Label text with Mermaid's line breaks as newlines
 *
 * @param {string} [label] Label as Mermaid returns it (if any)
 * @returns {string|undefined}
 */
function plainLabel(label) {
  if (label == null) return undefined;
  return decodeEntities(label.replace(/<br\s*\/?>/gi, "\n"));
}

/**
 * Member of a class as written in Mermaid, such as +String name or +eat(food) bool
 *
 * @param {Object} member Member as Mermaid's class parser returns it
 * @returns {string}
 */
export function memberText(member) {
  const visibility = member.visibility ?? "";
  const classifier = member.classifier ?? "";
  if (member.memberType !== "method")
    return decodeEntities(`${visibility}${member.id}${classifier}`);
  const returns = member.returnType ? ` ${member.returnType}` : "";
  return decodeEntities(
    `${visibility}${member.id}(${member.parameters ?? ""})${classifier}${returns}`,
  );
}

/**
 * Style from Mermaid style declarations, each one a property and value, or several split by commas
 *
 * @param {string[]} declarations Style declarations
 * @returns {Object|null}
 */
function declarationsToStyle(declarations) {
  const pairs = declarations
    .flatMap((d) => d.split(","))
    .map((d) => d.split(":").map((s) => s.trim()))
    .filter(([key, value]) => key && value);
  return pairs.length > 0 ? Object.fromEntries(pairs) : null;
}

/**
 * Class a node has (if any), without Mermaid's built-in default class
 *
 * @param {string} [cssClasses] Classes Mermaid lists for the node, split by spaces
 * @returns {string|null}
 */
function classNameOf(cssClasses) {
  return (
    (cssClasses ?? "").split(" ").find((n) => n && !MERMAID_CLASSES.has(n)) ??
    null
  );
}

// Classes Mermaid gives classes of its own accord, the default class and the one for a class with a
// link or click action.
const MERMAID_CLASSES = new Set(["default", "clickable"]);

/**
 * Style a class has of its own, without what its class definitions give it
 *
 * Mermaid adds the style of a class definition to every class that has it, and the default class
 * definition to every class, in the order the definitions are written. A value any of them gives
 * counts as theirs.
 *
 * @param {Object} styles Style of the class as Mermaid gives it (if any)
 * @param {Array<Object|null>} classStyles Styles of the class definitions that apply to it
 * @returns {Object|null}
 */
function ownStyle(styles, classStyles) {
  if (!styles) return null;
  const given = classStyles.filter(Boolean);
  const own = Object.entries(styles).filter(
    ([key, value]) => !given.some((style) => style[key] === value),
  );
  return own.length > 0 ? Object.fromEntries(own) : null;
}

// A link, callback or click statement, which ties an action to a class: its keyword, the class and
// the rest of the statement.
const INTERACTION =
  /^\s*(link|callback|click)\s+(`[^`]+`|[^\s`]+)\s+(.*?)\s*;?\s*$/;

/**
 * Link, callback and click statements of each class, as written
 *
 * Mermaid keeps what they do apart from the classes, so they are read from the text.
 *
 * @param {string} source Mermaid source text
 * @returns {Map<string, Array<{kind: string, rest: string}>>}
 */
function interactionsByClass(source) {
  const byClass = new Map();
  for (const line of source.split("\n")) {
    const match = line.match(INTERACTION);
    if (!match) continue;
    const id = match[2].replace(/^`|`$/g, "");
    byClass.set(id, [
      ...(byClass.get(id) ?? []),
      { kind: match[1], rest: match[3] },
    ]);
  }
  return byClass;
}

/**
 * Nearest namespace a namespace is in that the text declares itself, or the namespace itself
 *
 * @param {Map<string, Object>} namespaces Mermaid's namespaces by id
 * @param {string|null} id Namespace to start from
 * @returns {string|null}
 */
function declaredNamespace(namespaces, id) {
  let current = id;
  while (current) {
    const namespace = namespaces.get(current);
    if (!namespace) return null;
    if (namespace.explicit) return current;
    current = namespace.parent ?? null;
  }
  return null;
}

/**
 * Graph model of a class diagram
 *
 * Classes are nodes with their stereotypes, generic type, attributes and methods, each member as
 * written in Mermaid. Namespaces are subgraphs, nested the way their dotted names nest. Relations are edges with their relation, label and
 * the multiplicity at each end. The end with the relation's marker is the target. Notes are nodes
 * of their own, tied to their class by a note link. A lollipop interface is a node of its own too,
 * with its relation to the class that provides it, and that relation's target is the interface.
 * Mermaid numbers interfaces in the order they are written, so their ids are only stable while the
 * text is.
 *
 * A relation with a marker at both ends keeps the second end's marker as its relation and the first
 * end's as its source relation. Each relation knows whether its text writes its target first. Each class keeps its link, callback and click statements, and its own style apart from
 * its class definitions.
 *
 * The configuration in the front matter can draw the namespaces flat, each by its full name with
 * only the namespaces the text declares, and can hide the members of a class without any.
 *
 * @param {Object} db Mermaid's class diagram db
 * @param {Object} [context] The text the db was parsed from, and the configuration of its front matter
 * @param {string} [context.source] Mermaid source text
 * @param {Object} [context.config] Configuration of the front matter
 * @returns {Object}
 */
export function extractClassModel(db, { source = "", config = {} } = {}) {
  const isFlat = config.class?.hierarchicalNamespaces === false;
  const hidesEmptyMembers = config.class?.hideEmptyMembersBox === true;
  const namespaceMap = db.getNamespaces();
  const interactions = interactionsByClass(source);
  const classes = [...db.getClasses().values()];
  const classDefs = [...(db.styleClasses?.values() ?? [])].map(
    (styleClass) => ({
      name: styleClass.id,
      style: declarationsToStyle(styleClass.styles ?? []),
    }),
  );

  const seen = new Map();
  const edges = db.getRelations().map((relation) => {
    const atFirst = present(String(relation.relation.type1));
    const atSecond = present(String(relation.relation.type2));
    const isDashed = relation.relation.lineType === 1;
    const isTwoWay = atFirst !== null && atSecond !== null;
    const markedFirst = atFirst !== null && !isTwoWay;
    const marker = MARKERS[markedFirst ? atFirst : atSecond] ?? null;
    // The end with the marker is the target. Without a marker, the relation goes from first to second.
    const [source, target, sourceMultiplicity, targetMultiplicity] = markedFirst
      ? [
          relation.id2,
          relation.id1,
          relation.relationTitle2,
          relation.relationTitle1,
        ]
      : [
          relation.id1,
          relation.id2,
          relation.relationTitle1,
          relation.relationTitle2,
        ];
    const pair = `${source}_${target}`;
    const n = seen.get(pair) ?? 0;
    seen.set(pair, n + 1);
    return {
      id: `L_${pair}_${n}`,
      source,
      target,
      relation: classRelation(marker, isDashed),
      sourceRelation: isTwoWay
        ? classRelation(MARKERS[atFirst] ?? null, isDashed)
        : null,
      markerFirst: markedFirst,
      label: plainLabel(present(relation.title)) ?? null,
      sourceMultiplicity: plainLabel(present(sourceMultiplicity)) ?? null,
      targetMultiplicity: plainLabel(present(targetMultiplicity)) ?? null,
    };
  });

  const styleOf = (name) =>
    classDefs.find((classDef) => classDef.name === name)?.style ?? null;
  const classNodes = classes.map((c) => {
    const className = classNameOf(c.cssClasses);
    return {
      id: c.id,
      label: plainLabel(c.label) ?? c.id,
      type: CLASS_NODE_TYPE,
      role: null,
      generic: c.type || null,
      annotations: [...(c.annotations ?? [])],
      attributes: (c.members ?? []).map(memberText),
      methods: (c.methods ?? []).map(memberText),
      style: ownStyle(declarationsToStyle(c.styles ?? []), [
        styleOf("default"),
        styleOf(className),
      ]),
      className,
      interactions: interactions.get(c.id) ?? [],
      ...(hidesEmptyMembers && { hidesEmptyMembers: true }),
      parent: isFlat
        ? declaredNamespace(namespaceMap, c.parent ?? null)
        : (c.parent ?? null),
    };
  });

  const notes = [...(db.getNotes?.().values() ?? [])];
  const noteNodes = notes.map((note) => ({
    id: note.id,
    // A note breaks its lines with \n, the way Mermaid's examples write them, or with <br>.
    label: plainLabel(note.text)?.replace(/\\n/g, "\n") ?? "",
    type: NOTE_NODE_TYPE,
    role: null,
    attachedTo: note.class ?? null,
    style: null,
    className: null,
    parent: null,
  }));
  const noteLinks = notes
    .filter((note) => note.class)
    .map((note) => ({
      id: `${NOTE_LINK}_${note.id}`,
      source: note.id,
      target: note.class,
      relation: NOTE_LINK,
      label: null,
    }));

  const interfaceNodes = (db.interfaces ?? []).map((item) => ({
    id: item.id,
    label: item.label,
    type: INTERFACE_NODE_TYPE,
    role: null,
    attachedTo: item.classId,
    style: null,
    className: null,
    parent: null,
  }));

  const nodes = [...classNodes, ...noteNodes, ...interfaceNodes];
  // A relation to something the diagram doesn't hold as a node can't be drawn, so it is left out.
  const ids = new Set(nodes.map((n) => n.id));
  return {
    nodes,
    edges: [...edges, ...noteLinks].filter(
      (e) => ids.has(e.source) && ids.has(e.target),
    ),
    // A dotted namespace such as Company.Engineering is inside Company.Engineering's parent,
    // Company, which exists even when the text never declares it. Drawn flat, only the declared
    // namespaces are drawn, each by its full name.
    subgraphs: [...namespaceMap.values()]
      .filter((namespace) => !isFlat || namespace.explicit)
      .map((namespace) => ({
        id: namespace.id,
        label: isFlat
          ? namespace.id
          : (plainLabel(namespace.label) ?? namespace.id),
        parent: isFlat ? null : (namespace.parent ?? null),
      })),
    classDefs,
    direction: db.getDirection?.() || null,
  };
}
