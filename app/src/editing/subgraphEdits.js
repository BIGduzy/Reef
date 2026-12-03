// Directions a subgraph's content can flow in, in the order the subgraph inspector offers them.
// Without one it flows the way the diagram does.
export const SUBGRAPH_DIRECTIONS = [
  { direction: null, name: "Same as diagram" },
  { direction: "TB", name: "Top to bottom" },
  { direction: "LR", name: "Left to right" },
  { direction: "BT", name: "Bottom to top" },
  { direction: "RL", name: "Right to left" },
];

/**
 * Subgraph id that no node or subgraph has yet, such as Group1
 *
 * @param {Object} graph Graph model
 * @returns {string}
 */
export function nextSubgraphId(graph) {
  const taken = new Set([
    ...graph.nodes.map((n) => n.id),
    ...(graph.subgraphs ?? []).map((s) => s.id),
  ]);
  let n = 1;
  while (taken.has(`Group${n}`)) n++;
  return `Group${n}`;
}

/**
 * Ids of a subgraph and every subgraph inside it, at any depth
 *
 * @param {Object} graph Graph model
 * @param {string} id Subgraph
 * @returns {Set<string>}
 */
export function subgraphsWithin(graph, id) {
  const within = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const subgraph of graph.subgraphs ?? []) {
      if (!within.has(subgraph.id) && within.has(subgraph.parent)) {
        within.add(subgraph.id);
        grew = true;
      }
    }
  }
  return within;
}

/**
 * Whether an id is a subgraph of the graph
 *
 * @param {Object} graph Graph model
 * @param {string} id Id to look for
 * @returns {boolean}
 */
export function isSubgraph(graph, id) {
  return (graph.subgraphs ?? []).some((s) => s.id === id);
}

/**
 * Graph with one subgraph changed
 *
 * @param {Object} graph Graph model
 * @param {string} id Subgraph to change
 * @param {Object} fields Fields to set on the subgraph
 * @returns {Object}
 */
function withSubgraph(graph, id, fields) {
  return {
    ...graph,
    subgraphs: graph.subgraphs.map((s) =>
      s.id === id ? { ...s, ...fields } : s,
    ),
  };
}

/**
 * Graph without some subgraphs and nodes, and without the relations to or from them
 *
 * @param {Object} graph Graph model
 * @param {Set<string>} gone Ids of the subgraphs and nodes to leave out
 * @returns {Object}
 */
function without(graph, gone) {
  return {
    ...graph,
    nodes: graph.nodes.filter((n) => !gone.has(n.id)),
    subgraphs: graph.subgraphs.filter((s) => !gone.has(s.id)),
    edges: graph.edges.filter(
      (e) => !gone.has(e.source) && !gone.has(e.target),
    ),
  };
}

/**
 * Edits of subgraphs a command applies (if the command is one of them)
 *
 * The commands are these.
 * - `setSubgraphLabel` sets a subgraph's title, trimmed. An empty title shows its id.
 * - `setSubgraphDirection` sets the direction a subgraph's content flows in, or none to follow the
 *   diagram's.
 * - `setSubgraphClass` gives a subgraph a class, or none.
 * - `groupInSubgraph` puts a node or a subgraph in a new subgraph `id` with title `label`, which
 *   takes its place.
 * - `moveSubgraph` moves a subgraph with its content into `parent`, another subgraph, or to the top
 *   with null. It can't go into itself or a subgraph inside it.
 * - `ungroupSubgraph` removes a subgraph and leaves its content where the subgraph was.
 * - `deleteSubgraph` deletes a subgraph with everything in it.
 *
 * A removed subgraph takes its relations with it.
 *
 * @param {Object} graph Graph model
 * @param {Object} command Edit command
 * @returns {Object|null} The edited graph, or null when the command isn't a subgraph edit
 */
export function applySubgraphEdit(graph, command) {
  switch (command.kind) {
    case "setSubgraphLabel":
      return withSubgraph(graph, command.subgraph, {
        label: command.label.trim() || command.subgraph,
      });

    case "setSubgraphDirection":
      return withSubgraph(graph, command.subgraph, {
        direction: command.direction ?? null,
      });

    case "setSubgraphClass":
      return withSubgraph(graph, command.subgraph, {
        className: command.className ?? null,
      });

    case "groupInSubgraph": {
      const item =
        graph.nodes.find((n) => n.id === command.item) ??
        graph.subgraphs?.find((s) => s.id === command.item);
      if (!item) return graph;
      const group = {
        id: command.id,
        label: command.label ?? command.id,
        parent: item.parent ?? null,
        direction: null,
        style: null,
        className: null,
      };
      const moveIn = (other) =>
        other.id === command.item ? { ...other, parent: command.id } : other;
      return {
        ...graph,
        nodes: graph.nodes.map(moveIn),
        subgraphs: [...(graph.subgraphs ?? []).map(moveIn), group],
      };
    }

    case "moveSubgraph": {
      if (
        command.parent !== null &&
        subgraphsWithin(graph, command.subgraph).has(command.parent)
      )
        return graph;
      return withSubgraph(graph, command.subgraph, { parent: command.parent });
    }

    case "ungroupSubgraph": {
      const subgraph = graph.subgraphs.find((s) => s.id === command.subgraph);
      if (!subgraph) return graph;
      const moveOut = (item) =>
        item.parent === subgraph.id
          ? { ...item, parent: subgraph.parent }
          : item;
      return without(
        {
          ...graph,
          nodes: graph.nodes.map(moveOut),
          subgraphs: graph.subgraphs.map(moveOut),
        },
        new Set([subgraph.id]),
      );
    }

    case "deleteSubgraph": {
      const subgraphs = subgraphsWithin(graph, command.subgraph);
      const nodes = graph.nodes
        .filter((n) => subgraphs.has(n.parent))
        .map((n) => n.id);
      return without(graph, new Set([...subgraphs, ...nodes]));
    }

    default:
      return null;
  }
}
