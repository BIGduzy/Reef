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
 * Whether no relation joins something inside a subgraph to something outside it
 *
 * Like in Mermaid, only such a subgraph can flow in a direction of its own. Relations to the
 * subgraph itself don't count.
 *
 * @param {Object} graphModel Graph model
 * @param {Set<string>} inside Ids of what is inside the subgraph
 * @returns {boolean}
 */
export function isSelfContained(graphModel, inside) {
  return graphModel.edges.every(
    (e) => inside.has(e.source) === inside.has(e.target),
  );
}

/**
 * Whether a relation joins something inside a subgraph to something outside it
 *
 * @param {Object} graphModel Graph model
 * @param {string} id Subgraph
 * @returns {boolean}
 */
export function isBorderCrossed(graphModel, id) {
  return !isSelfContained(graphModel, contentOf(graphModel, id));
}
