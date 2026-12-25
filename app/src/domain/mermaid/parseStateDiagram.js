import { NOTE_LINK, NOTE_NODE_TYPE } from "../classDiagram";
import {
  nextStateNoteId,
  regionId,
  scopeEndpointId,
  STATE_NODE_TYPES,
  STATE_ROLES,
  TRANSITION,
} from "../stateDiagram";
import { decodeEntities } from "./entities";

// Name Mermaid gives a start or an end.
const ENDPOINT = "[*]";

// Node type of each kind of state Mermaid's parser gives.
const TYPES = {
  choice: STATE_NODE_TYPES.Choice,
  fork: STATE_NODE_TYPES.Fork,
  join: STATE_NODE_TYPES.Join,
};

/**
 * Text as Mermaid gives it, with its line breaks as newlines, its entities as characters and its
 * lines without the spaces around them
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
 * Style from Mermaid style declarations, each one a property and value, or several split by commas
 *
 * @param {string[]} [declarations] Style declarations (if any)
 * @returns {Object|null}
 */
function declarationsToStyle(declarations = []) {
  const pairs = declarations
    .flatMap((d) => d.split(","))
    .map((d) => d.split(":").map((s) => s.trim()))
    .filter(([key, value]) => key && value);
  return pairs.length > 0 ? Object.fromEntries(pairs) : null;
}

/**
 * Ids and the rest of a class or style statement, such as class A,B hot
 *
 * @param {string} text Statement as written
 * @returns {{ids: string[], value: string}}
 */
function idsAndValue(text) {
  const [, ids, value] =
    text.match(/^\w+\s+((?:[^\s,]+\s*,\s*)*[^\s,]+)\s+([\s\S]*?)\s*;?\s*$/) ??
    [];
  return { ids: ids?.split(",").map((id) => id.trim()) ?? [], value };
}

/**
 * Descriptions, kind, classes and style declarations of each state, from all the statements that
 * name it anywhere in the text
 *
 * Mermaid ignores classes and styles inside composite states, so its own list of states leaves
 * them out.
 *
 * @param {Object[]} statements Statements of Mermaid's syntax tree
 * @param {string} source Mermaid source text
 * @returns {Map<string, {descriptions: string[], type: string, classes: string[], styles: string[]}>}
 */
function stateFacts(statements, source) {
  const facts = new Map();
  const factsOf = (id) => {
    if (!facts.has(id))
      facts.set(id, {
        descriptions: [],
        type: "default",
        classes: [],
        styles: [],
      });
    return facts.get(id);
  };
  const addClass = (id, name) => {
    const { classes } = factsOf(id);
    if (!classes.includes(name)) classes.push(name);
  };
  const visit = (statement) => {
    if (statement.type === "State" || statement.type === "Composite") {
      if (statement.name !== ENDPOINT) {
        const fact = factsOf(statement.name);
        if (statement.description)
          fact.descriptions.push(statement.description);
        if (statement.pseudo) fact.type = statement.pseudo;
        if (statement.className) addClass(statement.name, statement.className);
      }
    } else if (statement.type === "Class" || statement.type === "Style") {
      const { start, end } = statement.range;
      const { ids, value } = idsAndValue(source.slice(start, end));
      for (const id of ids)
        if (statement.type === "Class") addClass(id, value);
        else factsOf(id).styles.push(value);
    }
    statement.children?.forEach(visit);
  };
  statements.forEach(visit);
  return facts;
}

/**
 * Graph model of a state diagram
 *
 * States, starts, ends, choices, forks and joins are nodes, and composite states and their
 * concurrent regions are subgraphs. Each scope, the diagram, a composite state or a region, has
 * its own start and end, named after the scope. Every node and subgraph is in the scope it is first
 * written in. Transitions are edges with their label. A note is a node of its own, tied to its
 * state by a note link, on the side of the state it is written on. Each scope keeps its direction,
 * and the diagram its accessible title and description.
 *
 * The structure is read from Mermaid's syntax tree of the text, so it follows the order of the text.
 *
 * @param {Object} model Mermaid's model of the state diagram
 * @param {Object} context The text the model was parsed from, and its syntax tree
 * @param {string} context.source Mermaid source text
 * @param {Object} context.ast Mermaid's syntax tree of the text
 * @returns {Object}
 */
export function extractStateModel(model, { source: text, ast }) {
  const facts = stateFacts(ast.children, text);
  const nodes = new Map();
  const subgraphs = new Map();
  const edges = [];
  const notes = [];
  const directions = new Map();
  const classesOf = (id) => facts.get(id)?.classes ?? [];
  const classOf = (id) => classesOf(id)[0] ?? null;
  // Classes after the first, which the editor doesn't change.
  const otherClassesOf = (id) => classesOf(id).slice(1).join(" ") || null;
  const labelOf = (id) => {
    const descriptions = (facts.get(id)?.descriptions ?? [])
      .map(plainText)
      .filter(Boolean);
    return descriptions.length > 0 ? descriptions.join("\n") : id;
  };

  const addNode = (id, scope, fields = {}) => {
    if (nodes.has(id) || subgraphs.has(id)) return;
    const state = facts.get(id);
    nodes.set(id, {
      id,
      label: labelOf(id),
      type: TYPES[state?.type] ?? STATE_NODE_TYPES.State,
      role: null,
      style: null,
      ownStyle: declarationsToStyle(state?.styles),
      className: classOf(id),
      classes: otherClassesOf(id),
      parent: scope,
      ...fields,
    });
  };
  // A start or an end is written as [*], and is the start or end of the scope it is in.
  const endpoint = (ref, scope, isStart) => {
    if (ref.name !== ENDPOINT) {
      visit(ref, scope);
      return ref.name;
    }
    const id = scopeEndpointId(scope, isStart ? "start" : "end");
    addNode(id, scope, {
      label: "",
      type: isStart ? STATE_NODE_TYPES.Start : STATE_NODE_TYPES.End,
      role: isStart ? STATE_ROLES.Start : STATE_ROLES.End,
      ownStyle: null,
      className: null,
    });
    return id;
  };

  const walk = (statements, scope) => {
    for (const statement of statements) {
      // Mermaid draws no state for one that is only declared, as in state A.
      if (statement.declaredOnly) continue;
      if (statement.type === "Direction") {
        const { start, end } = statement.range;
        directions.set(scope, text.slice(start, end).match(/\w+/g)[1]);
      } else if (statement.type === "Transition") {
        const [from, to] = statement.children;
        const source = endpoint(from, scope, true);
        const target = endpoint(to, scope, false);
        edges.push({
          source,
          target,
          label: plainText(statement.label) || null,
        });
      } else if (statement.type === "State" || statement.type === "Composite") {
        visit(statement, scope);
      } else if (statement.type === "Note" && !statement.floating) {
        visit({ name: statement.target }, scope);
        notes.push({
          state: statement.target,
          text: plainText(statement.text),
          position: `${statement.side} of`,
        });
      }
    }
  };
  // A state with statements is a composite state, whose concurrent regions (if any) each hold
  // their own.
  const visit = (state, scope) => {
    const { name: id, children = [] } = state;
    if (children.length === 0) {
      if (!subgraphs.has(id)) addNode(id, scope);
      return;
    }
    if (!subgraphs.has(id)) {
      nodes.delete(id);
      subgraphs.set(id, {
        id,
        label: labelOf(id),
        parent: scope,
        direction: null,
        style: null,
        className: classOf(id),
        classes: otherClassesOf(id),
      });
    }
    const regions = children.filter((s) => s.type === "Region");
    if (regions.length === 0) {
      walk(children, id);
      return;
    }
    regions.forEach((region, i) => {
      const inner = regionId(id, i + 1);
      subgraphs.set(inner, {
        id: inner,
        label: "",
        parent: id,
        direction: null,
        style: null,
        className: null,
        isRegion: true,
      });
      walk(region.children, inner);
    });
  };

  walk(ast.children, null);

  for (const [scope, direction] of directions)
    if (scope && subgraphs.has(scope))
      subgraphs.set(scope, { ...subgraphs.get(scope), direction });

  const seen = new Map();
  const transitions = edges.map((edge) => {
    const pair = `${edge.source}_${edge.target}`;
    const n = seen.get(pair) ?? 0;
    seen.set(pair, n + 1);
    return { id: `T_${pair}_${n}`, relation: TRANSITION, ...edge };
  });
  const noteNodes = [];
  for (const note of notes)
    noteNodes.push({
      id: nextStateNoteId(noteNodes, note.state),
      label: note.text,
      type: NOTE_NODE_TYPE,
      role: null,
      attachedTo: note.state,
      position: note.position,
      style: null,
      className: null,
      parent:
        nodes.get(note.state)?.parent ??
        subgraphs.get(note.state)?.parent ??
        null,
    });
  const classDefs = model.classes.map(({ id, styles }) => ({
    name: id,
    style: declarationsToStyle(styles) ?? {},
  }));
  return {
    nodes: [...nodes.values(), ...noteNodes],
    edges: [
      ...transitions,
      ...noteNodes.map((note) => ({
        id: `${NOTE_LINK}_${note.id}`,
        source: note.id,
        target: note.attachedTo,
        relation: NOTE_LINK,
        label: null,
      })),
    ],
    subgraphs: [...subgraphs.values()],
    classDefs,
    direction: directions.get(null) ?? null,
    accTitle: model.accTitle || null,
    accDescr: model.accDescr || null,
  };
}
