import {
  C4_NODE_TYPES,
  C4_RELATION,
  c4KindOf,
  elementIdFor,
  isC4Element,
  isNewElementId,
  takesBoundaryType,
  takesTechnology,
} from "../domain/c4";
import { darkenHex } from "./darkenHex";
import { applySubgraphEdit } from "./subgraphEdits";

// Id a new boundary gets, which nobody has picked.
const NEW_BOUNDARY_ID = /^Group\d+$/;

// Macro of a relation that is laid out in a direction, for each macro when its ends are swapped.
const FLIPPED_MACROS = {
  Rel_U: "Rel_D",
  Rel_Up: "Rel_Down",
  Rel_D: "Rel_U",
  Rel_Down: "Rel_Up",
  Rel_L: "Rel_R",
  Rel_Left: "Rel_Right",
  Rel_R: "Rel_L",
  Rel_Right: "Rel_Left",
};

/**
 * List with the fields of one item changed
 *
 * @param {Object[]} items Nodes, edges or subgraphs of a graph model
 * @param {string} id Item to change
 * @param {(item: Object) => Object} change Fields to set, from the item
 * @returns {Object[]}
 */
function changed(items, id, change) {
  return items.map((item) =>
    item.id === id ? { ...item, ...change(item) } : item,
  );
}

/**
 * Graph with an element or boundary known by another id, which its relations and content follow
 *
 * @param {Object} graph Graph model
 * @param {string} from Id it has
 * @param {string} to Id it gets
 * @returns {Object}
 */
function withId(graph, from, to) {
  const renamed = (id) => (id === from ? to : id);
  const follow = (item) => ({
    ...item,
    id: renamed(item.id),
    parent: renamed(item.parent),
  });
  return {
    ...graph,
    nodes: graph.nodes.map(follow),
    subgraphs: (graph.subgraphs ?? []).map(follow),
    edges: graph.edges.map((e) => ({
      ...e,
      source: renamed(e.source),
      target: renamed(e.target),
      scope: renamed(e.scope),
    })),
  };
}

/**
 * Graph with an element or boundary renamed, as typed
 *
 * An empty name keeps the one it has. The first name given to a new one also gives it an id made
 * from that name, so the text reads well. After that the id stays, since other text can use it.
 *
 * @param {Object} graph Graph model
 * @param {"nodes"|"subgraphs"} list List the element or boundary is in
 * @param {string} id Element or boundary to rename
 * @param {string} typed Name as typed
 * @returns {Object}
 */
function renameItem(graph, list, id, typed) {
  const label = typedText(typed);
  const item = graph[list].find((i) => i.id === id);
  if (!label || !item || label === item.label) return graph;
  const renamed = {
    ...graph,
    [list]: changed(graph[list], id, () => ({ label })),
  };
  const isNew =
    list === "nodes" ? isNewElementId(id) : NEW_BOUNDARY_ID.test(id);
  const nextId = isNew ? elementIdFor(graph, label) : null;
  return nextId ? withId(renamed, id, nextId) : renamed;
}

/**
 * Fields of an element that gets another type
 *
 * Only a container or a component keeps its technology, and a person can't be a store.
 *
 * @param {Object} node Element to change
 * @param {string} type Node type it gets
 * @returns {Object}
 */
function typeFields(node, type) {
  return {
    type,
    technology: takesTechnology(type) ? (node.technology ?? null) : null,
    store: type === C4_NODE_TYPES.Person ? null : (node.store ?? null),
  };
}

/**
 * Colors of its own something gets
 *
 * The border follows a new fill, unless it was given a color of its own. Colors that aren't given
 * stay as they are.
 *
 * @param {Object|null} [ownStyle] Colors it has of its own (if any)
 * @param {{fill?: string|null, color?: string, stroke?: string}} colors Colors to give it, with null
 * as the fill to take all of them away
 * @returns {Object|null}
 */
function ownColors(ownStyle, { fill, color, stroke }) {
  if (fill === null) return null;
  const { fill: lastFill, stroke: lastStroke } = ownStyle ?? {};
  const followsFill =
    !lastStroke || (!!lastFill && lastStroke === darkenHex(lastFill));
  return {
    ...ownStyle,
    ...(fill && { fill }),
    ...(fill && followsFill && { stroke: darkenHex(fill) }),
    ...(stroke && { stroke }),
    ...(color && { color }),
  };
}

/**
 * Text as typed in a field, where a typed line break of Mermaid is a new line
 *
 * @param {string} typed Text as typed
 * @returns {string}
 */
function typedText(typed) {
  return typed.replace(/[ \t]*<br\s*\/?>[ \t]*/gi, "\n").trim();
}

/**
 * Edges with one moved past the edge before or after it
 *
 * @param {Object[]} edges Edges of the graph
 * @param {string} id Edge to move
 * @param {number} by Places to move it by, 1 or -1
 * @returns {Object[]}
 */
function movedStep(edges, id, by) {
  const at = edges.findIndex((e) => e.id === id);
  if (at === -1 || !edges[at + by]) return edges;
  const moved = edges.toSpliced(at, 1);
  moved.splice(at + by, 0, edges[at]);
  return moved;
}

/**
 * Edits a C4 diagram command applies (if the command is one of them)
 *
 * - `setC4Kind` sets the kind of the diagram to `c4Kind`, such as C4Container.
 * - `setC4Text` sets a `field`, technology or description, of the `node`, `subgraph` or `edge` that
 *   `item` says `id` is to `value`. An empty value removes it.
 * - `setC4Store` makes `node` a `store`, db or queue, or neither with null. A person can't be one.
 * - `setC4External` sets whether `node` is `external`.
 * - `setC4BoundaryKind` sets the macro `subgraph` is written with to `boundary`.
 * - `setC4Colors` gives the `node` or `subgraph` that `item` says `id` is a `fill`, a border `stroke`
 *   or a text `color` of its own, or takes them all away with null as the fill.
 * - `setC4RelationColors` gives relation `edge` a `lineColor` or a `textColor` of its own, or takes
 *   them both away with null as the line color.
 * - `setC4Title` sets the title above the diagram to `title`. An empty one removes it.
 * - `setC4Direction` sets the `direction` the diagram flows in, or none with null.
 * - `addC4Element` adds an element `id` with `fields` and without relations, in boundary `parent`
 *   (if any).
 * - `moveC4Step` moves relation `edge` one place earlier or later, `by` -1 or 1, among the steps of
 *   a dynamic diagram.
 * - `setNodeLabel` and `setSubgraphLabel` rename an element or boundary. A new one gets an id from
 *   the first name it is given. `setEdgeLabel` sets the label of a relation.
 * - `setNodeType` sets the type of an element, `groupInSubgraph` makes the boundary that suits the
 *   kind of diagram, `setEdgeSourceRelation` makes a relation go both ways, or one way with null,
 *   and `flipEdge` swaps the ends of a relation.
 *
 * @param {Object} graph Graph model
 * @param {Object} command Edit command
 * @returns {Object|null} The edited graph, or null when the graph isn't a C4 diagram or the command
 * works the same in every diagram
 */
export function applyC4Edit(graph, command) {
  if (!graph.c4Kind) return null;
  const lists = { node: "nodes", subgraph: "subgraphs", edge: "edges" };
  const withItem = (item, id, change) => ({
    ...graph,
    [lists[item]]: changed(graph[lists[item]], id, change),
  });
  switch (command.kind) {
    case "setC4Kind":
      return { ...graph, c4Kind: c4KindOf(command.c4Kind).kind };

    case "setC4Text":
      return withItem(command.item, command.id, () => ({
        [command.field]: typedText(command.value) || null,
      }));

    case "setC4Store":
      return withItem("node", command.node, (node) => ({
        store: node.type === C4_NODE_TYPES.Person ? null : command.store,
      }));

    case "setC4External":
      return withItem("node", command.node, () => ({
        external: command.external,
      }));

    case "setC4BoundaryKind":
      return withItem("subgraph", command.subgraph, ({ technology }) => ({
        boundary: command.boundary,
        technology: takesBoundaryType(command.boundary)
          ? (technology ?? null)
          : null,
      }));

    case "setC4Colors":
      return withItem(command.item, command.id, ({ ownStyle }) => {
        const colors = ownColors(ownStyle, command);
        return { ownStyle: colors, style: colors };
      });

    case "setC4RelationColors":
      return withItem("edge", command.edge, ({ relationStyle }) => {
        const { lineColor, textColor } = command;
        const colors = {
          ...relationStyle,
          ...(lineColor !== undefined && { lineColor }),
          ...(textColor !== undefined && { textColor }),
          ...(lineColor === null && { textColor: null }),
        };
        const set = Object.entries(colors).filter(([, value]) => value);
        return {
          relationStyle: set.length > 0 ? Object.fromEntries(set) : null,
        };
      });

    case "setC4Title": {
      const textTitle = typedText(command.title).replace(/\s*\n\s*/g, " ");
      return { ...graph, textTitle: textTitle || null };
    }

    case "setC4Direction":
      return { ...graph, direction: command.direction };

    case "addC4Element":
      return {
        ...graph,
        nodes: [
          ...graph.nodes,
          {
            id: command.id,
            style: null,
            className: null,
            ...command.fields,
            parent: command.parent ?? null,
          },
        ],
      };

    case "moveC4Step":
      return {
        ...graph,
        edges: movedStep(graph.edges, command.edge, command.by),
      };

    case "setNodeLabel":
      return renameItem(graph, "nodes", command.node, command.label);

    case "setSubgraphLabel":
      return renameItem(graph, "subgraphs", command.subgraph, command.label);

    case "setEdgeLabel":
      return withItem("edge", command.edge, () => ({
        label: typedText(command.label ?? "") || null,
      }));

    case "setNodeType":
      if (!isC4Element(command)) return graph;
      return withItem("node", command.node, (node) =>
        typeFields(node, command.type),
      );

    case "groupInSubgraph": {
      const { boundary } = c4KindOf(graph.c4Kind);
      const grouped = applySubgraphEdit(graph, command);
      return {
        ...grouped,
        subgraphs: changed(grouped.subgraphs ?? [], command.id, () => ({
          boundary,
        })),
      };
    }

    case "setEdgeSourceRelation":
      return withItem("edge", command.edge, () => ({
        relation: C4_RELATION,
        sourceRelation: command.relation ? C4_RELATION : null,
        macro: null,
        index: null,
        markerFirst: false,
      }));

    case "flipEdge":
      return withItem("edge", command.edge, (edge) => ({
        source: edge.target,
        target: edge.source,
        macro: FLIPPED_MACROS[edge.macro] ?? edge.macro ?? null,
      }));

    default:
      return null;
  }
}
