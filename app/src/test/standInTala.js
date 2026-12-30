/**
 * Lays a graph out the way the reef-tala program answers, with everything in one column
 *
 * Stands in for the program in tests, see tala/layout.go for what it takes and gives. Every
 * relation is a straight line between the middles of its ends.
 *
 * @param {Object} graph Graph as the program takes it
 * @returns {Object}
 */
export function layOutInColumn(graph) {
  const ROOM = 60;
  const boxes = new Map();
  let y = 0;
  const place = ({ id, width, height }) => {
    const box = { id, x: 0, y, width, height };
    y += height + ROOM;
    boxes.set(id, box);
    return box;
  };
  const middle = (id) => {
    const box = boxes.get(id);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const nodes = graph.nodes.map(place);
  const groups = graph.groups.map(place);
  return {
    nodes,
    groups,
    edges: graph.edges.map((edge) => ({
      id: edge.id,
      points: [middle(edge.source), middle(edge.target)],
      labelPos: null,
    })),
  };
}

/**
 * Layout programs with only TALA, whose layouts finish when the test says so
 *
 * @returns {{programs: Object, runs: {graph: Object, signal: AbortSignal, finish: () => void, fail:
 * (message: string) => void}[]}} Programs for setLayoutPrograms, and each run so far
 */
export function heldTala() {
  const runs = [];
  const run = (engine, graph, { signal } = {}) =>
    new Promise((resolve, reject) => {
      signal?.addEventListener("abort", () => reject(signal.reason));
      runs.push({
        graph,
        signal,
        finish: () => resolve(layOutInColumn(graph)),
        fail: (message) => reject(new Error(message)),
      });
    });
  return { programs: { engines: async () => ["tala"], run }, runs };
}
