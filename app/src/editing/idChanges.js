/**
 * Ids that items of a list have after an edit, for those whose id the edit changed
 *
 * An edit that changes an id keeps the item in its place.
 *
 * @param {Object[]} [before] Items before the edit (if any)
 * @param {Object[]} [after] Items after the edit (if any)
 * @returns {Map<string, string>} New id by the id before
 */
function changedIds(before = [], after = []) {
  if (before.length !== after.length) return new Map();
  const ids = new Set(after.map((item) => item.id));
  return new Map(
    before
      .map((item, i) => [item.id, after[i].id])
      .filter(([from, to]) => from !== to && !ids.has(from)),
  );
}

/**
 * Ids an edit changed, such as renaming a class, which is known by its name, or swapping the ends of
 * a relation that is known by them
 *
 * @param {Object} before Graph before the edit
 * @param {Object} after Graph the edit made of it
 * @param {Object} [rules] How editing works in the diagram type (if known)
 * @returns {{node: Map<string, string>, subgraph: Map<string, string>, edge: Map<string, string>}}
 * New id by the id before, for each kind of item
 */
export function idChanges(before, after, rules) {
  const edgeId = rules?.edgeId ?? ((_, id) => id);
  return {
    node: changedIds(before.nodes, after.nodes),
    subgraph: changedIds(before.subgraphs, after.subgraphs),
    edge: new Map(
      after.edges
        .map((e) => [e.id, edgeId(after, e.id)])
        .filter(([from, to]) => from !== to),
    ),
  };
}

/**
 * Command with the ids it was made with replaced by the ones the items have now
 *
 * An id the graph still has is left alone, since it can belong to something newer.
 *
 * @param {Object} command Edit command
 * @param {Object} graph Graph the command is about to edit
 * @param {Object[]} changes Id changes of the edits applied since the command was made, in order
 * @returns {Object}
 */
export function withCurrentIds(command, graph, changes) {
  const items = { node: graph.nodes, subgraph: graph.subgraphs ?? [] };
  const has = (kind, id) => items[kind].some((item) => item.id === id);
  // A relation can end at a boundary, so an end is looked up among both.
  const current = (id) => {
    let now = id;
    for (const change of changes) {
      if (has("node", now) || has("subgraph", now)) break;
      now = change.node.get(now) ?? change.subgraph.get(now) ?? now;
    }
    return now;
  };
  const currentEdge = (id) =>
    graph.edges.some((e) => e.id === id)
      ? id
      : changes.reduce((now, change) => change.edge.get(now) ?? now, id);
  const lookups = {
    node: current,
    subgraph: current,
    source: current,
    target: current,
    parent: current,
    edge: currentEdge,
    // The item put in a new subgraph is an id, and other commands name the kind of item there.
    ...(command.kind === "groupInSubgraph"
      ? { item: current }
      : command.item && {
          id: command.item === "edge" ? currentEdge : current,
        }),
  };
  return Object.fromEntries(
    Object.entries(command).map(([key, value]) => [
      key,
      typeof value === "string" && lookups[key] ? lookups[key](value) : value,
    ]),
  );
}
