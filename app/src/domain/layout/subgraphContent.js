/**
 * Ids of the nodes and subgraphs inside a subgraph, at any depth
 *
 * @param {Object} graphModel Graph model
 * @param {string} id Subgraph
 * @returns {Set<string>}
 */
export function contentOf(graphModel, id) {
  const inside = new Set();
  let grew = true;
  while (grew) {
    grew = false;
    for (const item of [...graphModel.nodes, ...(graphModel.subgraphs ?? [])]) {
      const isIn = item.parent === id || inside.has(item.parent);
      if (isIn && !inside.has(item.id)) {
        inside.add(item.id);
        grew = true;
      }
    }
  }
  return inside;
}

/**
 * Whether a relation joins something inside a subgraph to something outside it
 *
 * Such a subgraph can't flow in a direction of its own. A relation to the subgraph itself doesn't
 * cross its border.
 *
 * @param {Object} graphModel Graph model
 * @param {string} id Subgraph
 * @returns {boolean}
 */
export function isBorderCrossed(graphModel, id) {
  const inside = contentOf(graphModel, id);
  return graphModel.edges.some(
    (e) => inside.has(e.source) !== inside.has(e.target),
  );
}
