import {
  diffGraphs,
  diffLines,
  EMPTY_GRAPH,
  layoutOnDiff,
} from "../domain/diff";
import { canAcceptReview, useDiagramStore } from "../stores/diagramStore";
import { applyGraphEdit } from "./applyGraphEdit";
import { layoutSteps } from "./editSource";
import { startRun } from "./latestRun";
import { preferredEngine } from "./preferredEngine";
import { runPipeline } from "./runPipeline";

/**
 * Accepts every change of a diagram's review
 *
 * The diagram becomes the changed file's text, which the file already holds. Accepting a deleted
 * file removes the diagram and its tab. Text that doesn't parse can't be accepted.
 *
 * @param {string} path Path of the diagram under review
 * @returns {void}
 */
export function acceptReview(path) {
  const store = useDiagramStore.getState();
  const diagram = store.diagrams[path];
  if (!diagram?.review || !canAcceptReview(diagram)) return;
  startRun(path);
  if (diagram.review.removed) store.removeDiagram(path);
  else store.acceptIncoming(path);
}

/**
 * Rejects the changes of a diagram's review that weren't accepted
 *
 * The diagram stays as it is and is written to the file, which also brings back a deleted file.
 *
 * @param {string} path Path of the diagram under review
 * @returns {void}
 */
export function rejectReview(path) {
  useDiagramStore.getState().closeReview(path);
}

/**
 * Accepts one change of a diagram's review
 *
 * The node, edge or subgraph is taken from the incoming side into the diagram, which isn't written
 * while the review is open. Once the diagram matches the incoming side, the incoming text is taken
 * as it is and the review closes.
 *
 * @param {string} path Path of the diagram under review
 * @param {{kind: string, id: string}} change Kind (`node`, `edge` or `subgraph`) and id of the change in the review's diff
 * @param {Object} [options]
 * @param {(source: string) => Promise<Object>} [options.parse] Parses source text, Mermaid's parser by default
 * @returns {Promise<void>}
 */
export async function acceptChange(path, change, { parse } = {}) {
  const incoming = useDiagramStore.getState().diagrams[path]?.review?.incoming;
  if (!incoming?.graph) return;
  await applyGraphEdit(
    path,
    { kind: "takeChange", incoming: incoming.graph, change },
    { parse },
  );
  const diagram = useDiagramStore.getState().diagrams[path];
  if (!diagram?.review?.incoming?.graph || !diagram.graph) return;
  const { marks } = diffGraphs(diagram.graph, diagram.review.incoming.graph);
  const isMatched = Object.values(marks).every((m) => m.size === 0);
  if (isMatched) useDiagramStore.getState().acceptIncoming(path);
}

/**
 * Inputs a review's differences are made from
 *
 * @param {Object} diagram Diagram with a review
 * @returns {{text: string, graph: Object|null, incoming: Object|null, removed: boolean}}
 */
function diffInputs(diagram) {
  return {
    text: diagram.text,
    graph: diagram.graph,
    incoming: diagram.review.incoming,
    removed: diagram.review.removed,
  };
}

/**
 * Whether two sets of review inputs are the same
 *
 * @param {Object} [a] Inputs of a review (if any)
 * @param {Object} b Inputs of a review
 * @returns {boolean}
 */
function sameInputs(a, b) {
  return (
    !!a &&
    a.text === b.text &&
    a.graph === b.graph &&
    a.incoming === b.incoming &&
    a.removed === b.removed
  );
}

/**
 * Differences between a diagram and the incoming side of its review
 *
 * The text differences are made once the incoming text is known. The diagram differences are made
 * when both sides have a graph model, as one laid out graph that holds both: what the incoming
 * side adds, what it removes, and what it changes. The diagram itself is laid out on that same
 * layout too, so the two line up side by side.
 *
 * @param {string} path Path of the diagram
 * @param {Object} diagram Diagram with a review
 * @param {Object} inputs Inputs of the review
 * @param {AbortSignal} signal Gives the layout up
 * @returns {Promise<Object>} Inputs, lines, and graph, positioned, marks, before, parts and the diagram's
 * layout on the diff (if any)
 */
async function reviewDiff(path, diagram, inputs, signal) {
  const incomingText = inputs.removed ? "" : inputs.incoming?.text;
  const diff = {
    inputs,
    lines:
      incomingText === undefined ? [] : diffLines(inputs.text, incomingText),
    graph: null,
    positioned: null,
    marks: null,
    before: null,
    parts: null,
    currentPositioned: null,
  };
  const incomingGraph = inputs.removed ? EMPTY_GRAPH : inputs.incoming?.graph;
  if (!inputs.graph || !incomingGraph) return diff;

  const { graph, marks, before, parts } = diffGraphs(
    inputs.graph,
    incomingGraph,
  );
  const outcome = await runPipeline(layoutSteps, {
    type: diagram.type,
    graph,
    preferredEngine: preferredEngine(path),
    signal,
  });
  if (!outcome.positioned) return diff;
  return {
    ...diff,
    graph,
    positioned: outcome.positioned,
    marks,
    before,
    parts,
    currentPositioned: layoutOnDiff(
      inputs.graph,
      incomingGraph,
      outcome.positioned,
    ),
  };
}

/**
 * Whether a diagram's own text has become the incoming text of its review, such as after taking
 * every change in the source panel
 *
 * @param {Object} diagram Diagram with a review
 * @returns {boolean}
 */
function matchesIncoming(diagram) {
  const { incoming, removed } = diagram.review;
  return (
    !removed &&
    incoming?.source !== undefined &&
    !diagram.isSourcePending &&
    diagram.text === incoming.text &&
    diagram.text === diagram.source
  );
}

/**
 * Keeps the differences of every review up to date
 *
 * Whenever a diagram under review or the incoming side of its review changes, its differences are
 * made again. Differences made from inputs that changed in the meantime are dropped. A review
 * whose diagram has become the incoming text closes.
 *
 * @returns {() => void} Stops keeping the differences up to date
 */
export function startReviewDiff() {
  // Inputs each review's differences are being made from.
  const inProgress = new Map();

  const sync = () => {
    const { diagrams } = useDiagramStore.getState();
    for (const [path, diagram] of Object.entries(diagrams)) {
      if (!diagram.review) continue;
      if (matchesIncoming(diagram)) {
        useDiagramStore.getState().acceptIncoming(path);
        continue;
      }
      const inputs = diffInputs(diagram);
      if (sameInputs(diagram.review.diff?.inputs, inputs)) continue;
      if (sameInputs(inProgress.get(path), inputs)) continue;
      inProgress.set(path, inputs);
      const { signal } = startRun(`${path} differences`);
      reviewDiff(path, diagram, inputs, signal).then((diff) => {
        if (inProgress.get(path) !== inputs) return;
        inProgress.delete(path);
        useDiagramStore.getState().setReviewDiff(path, diff);
      });
    }
  };

  const stop = useDiagramStore.subscribe(sync);
  sync();
  return stop;
}
