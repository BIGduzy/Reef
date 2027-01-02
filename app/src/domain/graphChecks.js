/** Structural errors shared by every graph renderer
 * @param {Object} graph Graph to validate
 * @returns {Object[]} All invalid ids and references
 */
export function graphChecks(graph) {
  const diagnostics = [];
  const report = (message) => diagnostics.push({ severity: "error", message });
  const vertices = new Set(),
    edges = new Set();
  for (const item of [...graph.nodes, ...(graph.subgraphs ?? [])]) {
    if (vertices.has(item.id)) report("Duplicate node " + item.id);
    vertices.add(item.id);
  }
  for (const edge of graph.edges) {
    if (edges.has(edge.id)) report("Duplicate edge " + edge.id);
    edges.add(edge.id);
    for (const id of [edge.source, edge.target])
      if (!vertices.has(id)) report("Missing endpoint " + id);
  }
  return diagnostics;
}
