import {
  diffGraphs,
  diffLines,
  EMPTY_GRAPH,
  isOwnChange,
  layoutOnDiff,
  reverseChange,
} from "../domain/diff";
import { serialize } from "../domain/mermaid";
import { canAcceptReview, useDiagramStore } from "../stores/diagramStore";
import { applyGraphEdit } from "./applyGraphEdit";
import { defaultParse, editSource, layoutSteps } from "./editSource";
import { graphEdit } from "./graphEdit";
import { startRun } from "./latestRun";
import { preferredEngines } from "./preferredEngines";
import { runPipeline } from "./runPipeline";

/**
 * Updates the incoming side of a review without changing the file or the editable diagram
 *
 * The text is available immediately so another line can be rejected while the layout runs.
 * Only the latest proposal can be accepted once it parses.
 *
 * @param {string} path Path of the diagram under review
 * @param {string} text Proposed text after a file change or a rejected line
 * @param {Object} [options]
 * @param {(source: string) => Promise<Object>} [options.parse] Parses the proposed text
 * @returns {Promise<void>}
 */
export async function reviewIncoming(
  path,
  text,
  { parse = defaultParse } = {},
) {
  const store = useDiagramStore.getState();
  const review = store.diagrams[path]?.review;
  if (!review || review.removed) return;
  const { signal } = startRun(`${path} incoming`);
  const proposal = { text };
  store.setReviewIncoming(path, proposal);
  const outcome = await runPipeline(editSource, {
    source: text,
    preferredEngines: preferredEngines(path),
    parse,
    signal,
  });
  const current = useDiagramStore.getState();
  if (current.diagrams[path]?.review?.incoming === proposal)
    current.setReviewIncoming(path, { ...outcome, text });
}

/**
 * Accepts every change of a diagram's review
 *
 * The diagram takes the remaining changes. Accepting a deleted file removes the diagram and its
 * tab. Text that doesn't parse can't be accepted.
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
 * The node, edge, subgraph or class is taken from the incoming side into the diagram, which isn't written
 * while the review is open. Once the diagram matches the incoming side, the incoming text is taken
 * as it is and the review closes.
 *
 * @param {string} path Path of the diagram under review
 * @param {{kind: string, id: string}} change Kind (`node`, `edge`, `subgraph` or `classDef`) and id of the change in the review's diff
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
  if (diagram?.review?.incoming !== incoming || !diagram.graph) return;
  if (graphsMatch(diagram.graph, incoming.graph))
    useDiagramStore.getState().acceptIncoming(path);
}

function graphsMatch(current, incoming) {
  const { marks } = diffGraphs(current, incoming);
  return Object.values(marks).every((m) => m.size === 0);
}

/**
 * Rejects one change on the canvas by taking the editable version into the incoming diagram
 *
 * The editable diagram stays untouched. The file is written only once the review closes.
 *
 * @param {string} path Path of the diagram under review
 * @param {{kind: string, id: string}} change Change in the review's diff
 * @param {Object} [options]
 * @param {(source: string) => Promise<Object>} [options.parse] Parses the proposed text
 * @returns {Promise<void>}
 */
export async function rejectChange(
  path,
  change,
  { parse = defaultParse } = {},
) {
  const store = useDiagramStore.getState();
  const diagram = store.diagrams[path];
  const { incoming, removed } = diagram?.review ?? {};
  if (
    removed ||
    !incoming?.graph ||
    !diagram.graph ||
    incoming.type !== diagram.type
  )
    return;
  const diff = diffGraphs(diagram.graph, incoming.graph);
  if (!isOwnChange(diff, change)) return;

  // Keep the last drawing on screen, but disable its decisions and Accept all until layout finishes.
  let proposal = { text: incoming.text, rejecting: true };
  const { signal } = startRun(`${path} incoming`);
  store.setReviewIncoming(path, proposal);
  const outcome = await runPipeline(graphEdit, {
    type: incoming.type,
    text: incoming.text,
    graph: incoming.graph,
    command: {
      kind: "takeChange",
      incoming: diagram.graph,
      change: reverseChange(diff, change),
    },
    preferredEngines: preferredEngines(path),
    signal,
    parse(source) {
      // A source-line decision during layout must use the text with this rejection applied.
      if (
        useDiagramStore.getState().diagrams[path]?.review?.incoming === proposal
      ) {
        proposal = { text: source, rejecting: true };
        store.setReviewIncoming(path, proposal);
      }
      return parse(source);
    },
  });
  const current = useDiagramStore.getState().diagrams[path];
  if (current?.review?.incoming !== proposal) return;
  if (outcome.source === undefined) {
    store.setReviewIncoming(path, incoming);
    store.setDiagramError(path, outcome.error);
    return;
  }
  // Keep the user's exact text on the last rejection. Comments and headers can still need review
  // even when the two drawings match.
  if (
    current.graph === diagram.graph &&
    !current.isSourcePending &&
    graphsMatch(current.graph, outcome.graph) &&
    serialize(current.type, current.graph, current.text) ===
      serialize(current.type, current.graph, incoming.text)
  ) {
    store.closeReview(path);
    return;
  }
  store.setReviewIncoming(path, { ...outcome, text: outcome.source });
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
    preferredEngines: preferredEngines(path),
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
      if (!diagram.review || diagram.review.incoming?.rejecting) continue;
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
