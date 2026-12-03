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
 * Descriptions, kind, classes and style declarations of each state, from all the statements that
 * name it anywhere in the text
 *
 * Mermaid's own list of states only has the states outside composite states.
 *
 * @param {Object[]} doc Mermaid's document of the text
 * @returns {Map<string, {descriptions: string[], type: string, classes: string[], styles: string[]}>}
 */
function stateFacts(doc) {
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
  const ids = (list) =>
    list
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
  const read = (state) => {
    if (state.start !== undefined) return;
    const fact = factsOf(state.id);
    const descriptions = [state.description ?? []].flat().filter(Boolean);
    fact.descriptions.push(...descriptions);
    if (state.type && state.type !== "default") fact.type = state.type;
    for (const name of state.classes ?? []) addClass(state.id, name);
  };
  const visit = (statements) => {
    for (const statement of statements ?? []) {
      if (statement.stmt === "state") {
        read(statement);
        visit(statement.doc);
      } else if (statement.stmt === "relation") {
        read(statement.state1);
        read(statement.state2);
      } else if (statement.stmt === "applyClass") {
        for (const id of ids(statement.id)) addClass(id, statement.styleClass);
      } else if (statement.stmt === "style") {
        for (const id of ids(statement.id))
          factsOf(id).styles.push(statement.styleClass);
      } else if (statement.type === "divider" || statement.doc) {
        visit(statement.doc);
      }
    }
  };
  visit(doc);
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
 * The structure is read from Mermaid's document of the text, so it follows the order of the text.
 *
 * @param {Object} db Mermaid's state diagram db
 * @returns {Object}
 */
export function extractStateModel(db) {
  const root = db.getRootDocV2?.() ?? { doc: [] };
  const facts = stateFacts(root.doc);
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
  const endpoint = (ref, scope) => {
    if (ref.start === undefined) return ref.id;
    const isStart = ref.start === true;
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

  const walk = (doc, scope) => {
    for (const statement of doc ?? []) {
      if (statement.stmt === "dir") {
        directions.set(scope, statement.value);
      } else if (statement.stmt === "relation") {
        const source = endpoint(statement.state1, scope);
        const target = endpoint(statement.state2, scope);
        for (const ref of [statement.state1, statement.state2])
          if (ref.start === undefined) visit(ref, scope);
        edges.push({
          source,
          target,
          label: plainText(statement.description) || null,
        });
      } else if (statement.stmt === "state") {
        visit(statement, scope);
        if (statement.note)
          notes.push({
            state: statement.id,
            text: plainText(statement.note.text),
            position: statement.note.position?.trim() ?? "right of",
          });
      }
    }
  };
  // A state with a document is a composite state, whose concurrent regions (if any) are its
  // dividers.
  const visit = (state, scope) => {
    if (!state.doc || state.doc.length === 0) {
      if (!subgraphs.has(state.id)) addNode(state.id, scope);
      return;
    }
    if (!subgraphs.has(state.id)) {
      nodes.delete(state.id);
      subgraphs.set(state.id, {
        id: state.id,
        label: labelOf(state.id),
        parent: scope,
        direction: null,
        style: null,
        className: classOf(state.id),
        classes: otherClassesOf(state.id),
      });
    }
    const dividers = state.doc.filter((s) => s.type === "divider");
    if (dividers.length === 0) {
      walk(state.doc, state.id);
      return;
    }
    dividers.forEach((divider, i) => {
      const id = regionId(state.id, i + 1);
      subgraphs.set(id, {
        id,
        label: "",
        parent: state.id,
        direction: null,
        style: null,
        className: null,
        isRegion: true,
      });
      walk(divider.doc, id);
    });
  };

  walk(root.doc, null);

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
  const classDefs = [...(db.getClasses?.() ?? new Map())].map(
    ([name, styleClass]) => ({
      name,
      style: declarationsToStyle(styleClass.styles) ?? {},
    }),
  );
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
    accTitle: db.getAccTitle?.() || null,
    accDescr: db.getAccDescription?.() || null,
  };
}
