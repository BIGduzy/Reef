import {
  BOUNDARIES_IN_ROW,
  SHAPES_IN_ROW,
  C4_BACK_RELATION,
  C4_BOUNDARIES,
  C4_NODE_TYPES,
  C4_RELATION,
  C4_RELATION_MACROS,
  freeId,
  relationId,
} from "../c4";
import { contrastingText } from "../mindmap";
import { decodeEntities } from "./entities";

// Node type of each family of elements in Mermaid's model.
const TYPES = {
  person: C4_NODE_TYPES.Person,
  system: C4_NODE_TYPES.System,
  container: C4_NODE_TYPES.Container,
  component: C4_NODE_TYPES.Component,
};

// Fields of Mermaid's model that are kept as named arguments of the statement itself, and as those
// of its UpdateElementStyle.
const NAMED_FIELDS = ["sprite", "tags", "link"];
const NAMED_STYLE_FIELDS = ["shadowing", "shape", "legendText", "legendSprite"];

/**
 * Text as Mermaid gives it, with its line breaks as newlines and its entities as characters
 *
 * @param {string} [text] Text from Mermaid's parser (if any)
 * @returns {string}
 */
function plainText(text) {
  return decodeEntities((text ?? "").replace(/<br\s*\/?>/gi, "\n"))
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .trim();
}

/**
 * Fields that have a value as named arguments, in the order of the names
 *
 * @param {Object} item Element, boundary or relation of Mermaid's model
 * @param {string[]} names Names of the fields
 * @returns {{name: string, value: string}[]}
 */
function namedArguments(item, names) {
  return names
    .filter((name) => item[name])
    .map((name) => ({ name, value: plainText(item[name]) }));
}

/**
 * Colors an element or boundary has of its own (if any)
 *
 * @param {Object} item Element or boundary of Mermaid's model
 * @returns {{fill?: string, stroke?: string, color?: string}|null}
 */
function ownColors({ bgColor, borderColor, fontColor }) {
  const colors = {
    ...(bgColor && { fill: bgColor }),
    ...(borderColor && { stroke: borderColor }),
    ...(fontColor && { color: fontColor }),
  };
  return Object.keys(colors).length > 0 ? colors : null;
}

/**
 * Style something is drawn with, which gives text without a color of its own one that reads well on
 * the fill (if any)
 *
 * @param {Object|null} colors Colors it has of its own (if any)
 * @returns {Object|null}
 */
function drawnColors(colors) {
  if (!colors?.fill?.startsWith("#") || colors.color) return colors;
  return { ...colors, color: contrastingText(colors.fill) };
}

/**
 * Boundary each boundary is in, by index, with -1 for the top
 *
 * A boundary that is opened again inside itself would be in itself. The first boundary of such a
 * cycle goes to the top, as Mermaid draws it.
 *
 * @param {Object[]} boundaries Boundaries of Mermaid's model
 * @returns {number[]}
 */
function boundaryParents(boundaries) {
  const parents = boundaries.map((b) => b.parent);
  parents.forEach((_, start) => {
    const seen = new Set();
    let at = parents[start];
    while (at !== -1 && at !== start && !seen.has(at)) {
      seen.add(at);
      at = parents[at];
    }
    if (at === start) parents[start] = -1;
  });
  return parents;
}

/**
 * Macro of each boundary and relation, and the boundary each relation is written in, from Mermaid's
 * syntax tree, by the id of the statement
 *
 * @param {Object[]} statements Statements of the syntax tree
 * @returns {{macros: Map<string, string>, scopes: Map<string, string>, indexes: Map<string, string>}}
 * The macros, the alias of the boundary around each relation in one, and the index of each relation
 * that has one
 */
function writtenStatements(statements) {
  const macros = new Map();
  const scopes = new Map();
  const indexes = new Map();
  const visit = (statement, scope) => {
    if (statement.type === "Boundary") {
      // The last statement of a boundary that is opened again decides what it is.
      macros.set(`boundary:${statement.alias}`, statement.macro);
      statement.children.forEach((child) => visit(child, statement.alias));
    } else if (statement.type === "Relation") {
      macros.set(statement.id, statement.macro);
      if (scope !== null) scopes.set(statement.id, scope);
      if (statement.macro === "RelIndex")
        indexes.set(statement.id, statement.args[0].value);
    }
  };
  statements.forEach((statement) => visit(statement, null));
  return { macros, scopes, indexes };
}

/**
 * Macro a boundary is written back with, and the type or technology it is given (if any)
 *
 * @param {Object} boundary Boundary of Mermaid's model
 * @param {string} [written] Macro the boundary was written with (if any)
 * @returns {{boundary: string, technology: string|null}}
 */
function boundaryKind({ nodeKind, type }, written) {
  const details = C4_BOUNDARIES[written];
  if (nodeKind) {
    const macro =
      details?.nodeKind === nodeKind
        ? written
        : { node: "Deployment_Node", nodeL: "Node_L", nodeR: "Node_R" }[
            nodeKind
          ];
    // A deployment node without a type gets the type node from Mermaid.
    const technology = type === "node" ? null : plainText(type) || null;
    return { boundary: macro, technology };
  }
  if (details?.type && details.type === type)
    return { boundary: written, technology: null };
  // A boundary without a type gets the type system from Mermaid.
  const technology = type === "system" ? null : plainText(type) || null;
  return { boundary: "Boundary", technology };
}

/**
 * Title written in the text of the diagram itself (if any), and not only in its front matter
 *
 * @param {string} source Mermaid source text
 * @param {string} [title] Title from Mermaid's parser (if any)
 * @returns {string|null}
 */
function titleInText(source, title) {
  const body = source.replace(/^\s*---\r?\n[\s\S]*?\r?\n---/, "");
  return /^[ \t]*title\b/m.test(body) ? plainText(title) || null : null;
}

/**
 * Graph model of a C4 diagram
 *
 * Elements are nodes, with their technology, description, kind of store (if any) and whether they
 * are external. Boundaries and deployment nodes are subgraphs, known by the macro they are written
 * with. Relations are edges, with their technology and the boundary they are written in. What the
 * editor doesn't change, such as sprites, tags and links, is kept as named arguments. The graph
 * keeps the kind of diagram, its direction, title, layout settings and accessible title and
 * description.
 *
 * Mermaid lets an element and a boundary have the same alias, and takes a relation to it as one to
 * the element. The boundary gets an id of its own.
 *
 * @param {Object} model Mermaid's model of the C4 diagram
 * @param {Object} context The text the model was parsed from, and its syntax tree
 * @param {string} context.source Mermaid source text
 * @param {Object} context.ast Mermaid's syntax tree of the text
 * @returns {Object}
 */
export function extractC4Model(model, { source, ast }) {
  const { macros, scopes, indexes } = writtenStatements(ast.children);
  const taken = new Set();
  // Id of the first element and of the first boundary with each alias.
  const elementIds = new Map();
  const boundaryIds = new Map();
  const addId = (ids, alias, fallback) => {
    const id = freeId(taken, alias || fallback);
    taken.add(id);
    if (!ids.has(alias)) ids.set(alias, id);
    return id;
  };
  const elements = model.elements.map((e) =>
    addId(elementIds, e.alias, "element"),
  );
  const boundaries = model.boundaries.map((b) =>
    addId(boundaryIds, b.alias, "boundary"),
  );
  const parentId = (index) => (index === -1 ? null : boundaries[index]);
  const idOf = (alias) => elementIds.get(alias) ?? boundaryIds.get(alias);

  const nodes = model.elements.map((element, i) => {
    const kind = element.kind.replace(/^external_/, "");
    const [family, store = null] = kind.split("_");
    const ownStyle = ownColors(element);
    return {
      id: elements[i],
      label: plainText(element.label),
      type: TYPES[family],
      role: null,
      store,
      external: kind !== element.kind,
      technology: plainText(element.techn) || null,
      description: plainText(element.descr) || null,
      named: [
        ...namedArguments(element, ["type", ...NAMED_FIELDS]),
        ...element.extra.map(({ name, value }) => ({
          name,
          value: plainText(value),
        })),
      ],
      namedStyle: namedArguments(element, NAMED_STYLE_FIELDS),
      style: drawnColors(ownStyle),
      ownStyle,
      className: null,
      parent: parentId(element.parent),
    };
  });

  const parents = boundaryParents(model.boundaries);
  const subgraphs = model.boundaries.map((boundary, i) => {
    const ownStyle = ownColors(boundary);
    return {
      id: boundaries[i],
      label: plainText(boundary.label),
      parent: parentId(parents[i]),
      direction: boundary.direction ?? null,
      ...boundaryKind(boundary, macros.get(`boundary:${boundary.alias}`)),
      description: plainText(boundary.descr) || null,
      named: [
        ...namedArguments(boundary, ["techn", ...NAMED_FIELDS]),
        ...boundary.extra.map(({ name, value }) => ({
          name,
          value: plainText(value),
        })),
      ],
      namedStyle: namedArguments(boundary, NAMED_STYLE_FIELDS),
      style: drawnColors(ownStyle),
      ownStyle,
      className: null,
    };
  });

  const isDynamic = model.c4Type === "C4Dynamic";
  const relations = model.relations.map((relation, i) => {
    const { kind } = relation;
    const written = macros.get(relation.ast);
    // A kind Mermaid doesn't know is drawn as a plain relation.
    const isWritten =
      C4_RELATION_MACROS[written] === kind ||
      !Object.values(C4_RELATION_MACROS).includes(kind);
    const macro = isWritten
      ? written
      : Object.keys(C4_RELATION_MACROS).find(
          (name) => C4_RELATION_MACROS[name] === kind,
        );
    const style = Object.fromEntries(
      ["textColor", "lineColor", "offsetX", "offsetY"]
        .filter((name) => relation[name] !== undefined && relation[name] !== "")
        .map((name) => [name, relation[name]]),
    );
    return {
      source: idOf(relation.from),
      target: idOf(relation.to),
      relation: kind === "rel_b" ? C4_BACK_RELATION : C4_RELATION,
      sourceRelation: kind === "birel" || kind === "rel_b" ? C4_RELATION : null,
      label: plainText(relation.label) || null,
      technology: plainText(relation.techn) || null,
      description: plainText(relation.descr) || null,
      macro,
      index: indexes.get(relation.ast) ?? null,
      // Mermaid numbers the relations of a dynamic diagram in the order they are written, and
      // doesn't use the index of a RelIndex.
      step: isDynamic ? i + 1 : null,
      // A relation written as going up has its target above its source.
      markerFirst: kind === "rel_u",
      named: [
        ...namedArguments(relation, NAMED_FIELDS),
        ...relation.extra.map(({ name, value }) => ({
          name,
          value: plainText(value),
        })),
      ],
      relationStyle: Object.keys(style).length > 0 ? style : null,
      scope: boundaryIds.get(scopes.get(relation.ast)) ?? null,
    };
  });

  const edges = relations.map((edge) => ({
    id: relationId(relations, edge),
    ...edge,
  }));

  const textTitle = titleInText(source, model.title);
  return {
    c4Kind: model.c4Type,
    nodes,
    subgraphs,
    edges,
    classDefs: [],
    direction: model.direction ?? null,
    ...(textTitle && { title: textTitle }),
    textTitle,
    accTitle: model.accTitle || null,
    accDescr: model.accDescr || null,
    shapesInRow: model.shapeInRow ?? SHAPES_IN_ROW,
    boundariesInRow: model.boundaryInRow ?? BOUNDARIES_IN_ROW,
    keepsRelationsClear: true,
  };
}
