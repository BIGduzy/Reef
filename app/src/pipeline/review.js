import {
  diffGraphs,
  diffLines,
  EMPTY_GRAPH,
  layoutOnDiff,
  reviewRoutes,
} from "../domain/diff";
import { itemChanges, pendingChanges } from "../domain/diff/documentDiff";
import { useDiagramStore, canAcceptReview } from "../stores/diagramStore";
import {
  bridgeFor,
  buffer,
  fileMap,
  fileChanges,
  patched,
  readView,
} from "./documents";
import { applySource } from "./applySource";
import { editSource, layoutSteps } from "./editSource";
import { startRun, unfinishedEdit } from "./latestRun";
import { preferredEngines } from "./preferredEngines";
import { runPipeline } from "./runPipeline";

const state = useDiagramStore.getState;
const current = (id) => state().diagrams[id];
const same = (a, b) => !fileChanges(a, b).length;
const frames = new Map();
const decisionsInFlight = new Map();
const inlineActions = new Map();

function draw(id, document, bridge, files, view, signal) {
  const source = buffer(document, files);
  return runPipeline(editSource, {
    source,
    preferredEngines: preferredEngines(id),
    signal,
    parse: () => readView(bridge, files, view),
  });
}

async function apply(bridge, review, into, selected) {
  if (!selected.length) return into;
  if (same(into, review.base) && selected.length === review.proposals.length)
    return review.disk;
  const changes = selected.map(({ id, fingerprint, conflicts }) => ({
    id,
    fingerprint,
    ...(conflicts?.length && { resolve: true }),
  }));
  const result = await bridge.apply({
    changes,
    base: review.base,
    from: review.disk,
    into,
  });
  return patched(into, result);
}

async function drawDiff(id, diagram, incoming, changes, signal, preview) {
  const { graph, text } = diagram;
  const view = preview ?? diagram.view ?? id;
  const inputs = { text, graph, incoming, view };
  const diff = {
    inputs,
    lines: typeof text === "string" ? diffLines(text, incoming.text ?? "") : [],
    positioned: null,
    actions: itemChanges(changes, view),
  };
  if (incoming.error) return diff;
  // A new or deleted view has one empty side. Never compare two different views.
  const left = preview ? EMPTY_GRAPH : (graph ?? EMPTY_GRAPH);
  const right =
    incoming.view && incoming.view !== view
      ? EMPTY_GRAPH
      : (incoming.graph ?? EMPTY_GRAPH);
  if (!graph && !incoming.graph) return diff;
  const visual = diffGraphs(left, right);
  if (!visual.graph.can && left.can) visual.graph.can = left.can;
  // Mermaid's source ranges point into the actual projection. A drawn change
  // can be real even when no individual source operation is safe to offer.
  const canvas = await bridgeFor(id).canvasReview?.({
    base: diagram.review.base,
    disk: diagram.review.disk,
    draft: left,
    incoming,
    changes,
  });
  if (canvas) diff.actions = canvas.actions;
  if (
    left.title !== right.title &&
    changes.some((change) =>
      change.items.some(
        (item) =>
          item.view === view && (item.after ?? item.before)?.kind === "title",
      ),
    )
  ) {
    diff.title = { view, before: left.title, after: right.title };
  }
  // Only proposals are marked. A human edit is never an incoming deletion.
  for (const [plural, marks] of Object.entries(visual.marks)) {
    const kind = plural.slice(0, -1);
    for (const key of marks.keys()) {
      if ((canvas?.visible ?? diff.actions).has(kind + ":" + key)) continue;
      const edge =
        kind === "edge" && visual.graph.edges.find((e) => e.id === key);
      if (
        !canvas &&
        edge &&
        [edge.source, edge.target].some((end) =>
          diff.actions.has("node:" + end),
        )
      )
        continue;
      marks.delete(key);
      visual.before[plural].delete(key);
    }
  }
  const routes = reviewRoutes(visual);
  const outcome = await runPipeline(layoutSteps, {
    type: diagram.type ?? incoming.type,
    graph: routes.graph,
    preferredEngines: preferredEngines(id),
    signal,
  });
  if (!outcome.positioned) return diff;
  return {
    ...diff,
    ...visual,
    positioned: {
      ...outcome.positioned,
      edges: outcome.positioned.edges.filter((e) => !routes.extra.has(e.id)),
    },
    currentPositioned: preview
      ? null
      : layoutOnDiff(left, right, outcome.positioned),
  };
}

function close(id, review, extra = {}, decisions = review.decisions) {
  if (current(id)?.review !== review) return;
  // Until the server acknowledges the save, a newer disk revision must
  // still be compared with the same base and the choices just made.
  const source = extra.text ?? current(id).text;
  const resolution =
    !extra.discard && same(fileMap(id, source), review.disk)
      ? null
      : { base: review.base, decisions, added: review.added };
  state().updateDocument(id, { review: null, resolution, ...extra });
}

// Keep proposals requiring a rejected declaration in the list, but leave
// them out of the preview and batch acceptance. Follow indirect dependencies too.
function excludedChanges(proposals, decisions, human) {
  const available = new Set(human.flatMap((c) => c.provides ?? []));
  const excluded = new Map();
  const missing = new Map();
  const exclude = (c, cause) => {
    excluded.set(c.id, cause);
    for (const id of c.provides ?? [])
      if (!available.has(id)) missing.set(id, cause);
  };
  for (const c of proposals) {
    const decision = decisions[c.id];
    if (decision?.fingerprint === c.fingerprint && !decision.accept)
      exclude(c, c);
  }
  let count;
  do {
    count = excluded.size;
    for (const c of proposals) {
      if (excluded.has(c.id)) continue;
      const need = c.needs?.find((id) => missing.has(id));
      if (need) exclude(c, missing.get(need));
    }
  } while (count !== excluded.size);
  return excluded;
}

async function update(id, diagram, bridge, signal) {
  const { review } = diagram;
  const document = diagram.document ?? bridge.document;
  const { base, disk, decisions, removed, added } = review;
  const draft = added && !diagram.text ? {} : fileMap(id, diagram.text);
  const latest = () =>
    !signal.aborted &&
    current(id)?.review === review &&
    current(id).text === diagram.text &&
    current(id).graph === diagram.graph;
  if (
    same(draft, disk) &&
    !diagram.isSourcePending &&
    diagram.source === diagram.text
  ) {
    close(id, review);
    return;
  }
  const selectedView = review.preview ?? diagram.view;
  let incoming = removed
    ? { text: "", graph: null }
    : await draw(id, document, bridge, disk, selectedView, signal);
  if (!latest()) return;
  let proposals = [],
    human = [],
    changes = [];
  // Even an invalid revision can contain independent edits. List every
  // changed file before allowing a rejection. Acceptance still needs a valid view.
  try {
    proposals = await bridge.diff({ before: base, after: disk });
    if (!same(base, draft))
      human = await bridge.diff({ before: base, after: draft });
    changes = pendingChanges(proposals, human, decisions);
    if (!latest()) return;
    if (!changes.length && !diagram.isSourcePending) {
      if (proposals.length || same(base, disk)) {
        close(id, review, {
          discard: !!added && !diagram.text && !same(draft, disk),
        });
        return;
      }
      throw new Error("Unaccounted source changes");
    }
    const excluded = excludedChanges(proposals, decisions, human);
    for (const change of changes) {
      const cause = excluded.get(change.id);
      if (cause) change.blockedBy = cause.title;
    }
    if (!incoming.error && excluded.size) {
      const kept = proposals.filter((c) => !excluded.has(c.id));
      const projected = await apply(
        bridge,
        { ...review, proposals },
        base,
        kept,
      );
      const shown = await draw(
        id,
        document,
        bridge,
        projected,
        selectedView,
        signal,
      );
      if (shown.error) throw new Error(shown.error.message);
      incoming = shown;
    }
  } catch (error) {
    incoming = {
      ...incoming,
      error: { kind: "review", message: error.message },
    };
  }
  incoming = {
    ...incoming,
    text: incoming.source ?? buffer(document, disk),
    ...incoming.meta,
  };
  const views = [...(diagram.views ?? [])];
  for (const view of incoming.views ?? [])
    if (!views.some((v) => v.id === view.id))
      views.push({ ...view, added: true });
  const preview = views.find((v) => v.added && v.id === review.preview)?.id;
  const diff = await drawDiff(id, diagram, incoming, changes, signal, preview);
  if (!latest()) return;
  const lastGood = incoming.error ? review.lastGood : { incoming, diff };
  state().updateDocument(id, {
    review: {
      ...review,
      proposals,
      views,
      preview,
      human,
      changes,
      incoming,
      diff,
      lastGood,
      loading: false,
    },
  });
}

/** Wait for the current review to use the document's latest text and view
 * @param {string} id Document id
 * @returns {Promise<void>|undefined}
 */
export function refreshReview(id) {
  return schedule(id);
}

function schedule(id, bridge) {
  const diagram = current(id);
  const review = diagram?.review;
  if (!review || review.deciding) return;
  const previous = frames.get(id);
  if (
    previous?.review === review &&
    previous.graph === diagram.graph &&
    previous.text === diagram.text
  )
    return previous.promise;
  if (
    !review.loading &&
    review.diff?.inputs.graph === diagram.graph &&
    review.diff.inputs.text === diagram.text
  )
    return;
  const { signal } = startRun(id + " differences");
  const frame = { review, graph: diagram.graph, text: diagram.text };
  frames.set(id, frame);
  frame.promise = Promise.resolve()
    .then(() => update(id, diagram, bridge ?? bridgeFor(id), signal))
    .catch((error) => {
      if (current(id)?.review === review && !signal.aborted)
        state().updateDocument(id, {
          review: {
            ...review,
            loading: false,
            incoming: { error: { message: error.message } },
            diff: {
              inputs: { graph: diagram.graph, text: diagram.text },
              lines: [],
            },
          },
        });
    })
    .finally(() => {
      if (frames.get(id) === frame) frames.delete(id);
    });
  return frame.promise;
}

/** Starts or updates one review without moving its common base
 * @param {string} id Document id
 * @param {Object} disk Current disk revision
 * @param {Object} [options] Restored state and parse options
 * @returns {Promise<void>}
 */
export async function receive(
  id,
  disk,
  { base, decisions, added, parse } = {},
) {
  const diagram = current(id);
  const bridge = bridgeFor(id, parse);
  const document = diagram.document ?? bridge.document;
  const previous = diagram.review ?? diagram.resolution;
  const common = base ?? previous?.base ?? fileMap(id, diagram.diskText);
  const removed = document.can.text && !(id in disk);
  const review = {
    base: common,
    disk,
    decisions: decisions ?? previous?.decisions ?? {},
    removed,
    added: added ?? previous?.added,
    loading: true,
    lastGood: previous?.lastGood,
    preview: previous?.preview,
    changes: [],
    incoming: { text: buffer(document, disk) },
  };
  state().updateDocument(id, {
    diskText: removed ? null : buffer(document, disk),
    discard: false,
    resolution: null,
    review,
    ...(parse && { bridge }),
  });
  await schedule(id, bridge);
}

/** Shows a document view, including one that only exists on the incoming side
 * @param {string} id Document id
 * @param {string} view View id
 * @returns {Promise<void>}
 */
export async function selectView(id, view) {
  const diagram = current(id);
  if (
    !diagram ||
    diagram.refreshing ||
    diagram.review?.deciding ||
    unfinishedEdit(id)
  )
    return;
  const review = diagram.review;
  const views = review?.views ?? diagram.views ?? [];
  const target = views.find((v) => v.id === view);
  const from = review?.preview ?? diagram.view;
  if (!target || view === from) return;
  const added = target.added;
  if (added || review?.preview) {
    state().updateDocument(id, {
      review: { ...review, preview: added ? view : undefined, loading: true },
    });
  }
  if (added) await schedule(id);
  else await applySource(id, diagram.text, { view });

  // Keep the path on this document. Only record a completed navigation, and
  // collapse loops when a link, the picker or Back returns to an ancestor.
  const next = current(id);
  if (!next || (next.review?.preview ?? next.view) !== view) return;
  const path = [...(diagram.viewPath ?? []), from].filter((id) =>
    views.some((v) => v.id === id),
  );
  const index = path.indexOf(view);
  state().updateDocument(id, {
    viewPath:
      view === views[0].id ? [] : index < 0 ? path : path.slice(0, index),
  });
}

/** Rejects the proposal corresponding to an inline source change
 * @param {string} id Document id
 * @param {Object|Object[]|string} choice Operations on one line, or replacement text with a parser override
 * @param {Object} [options] Optional parser for a new incoming revision
 * @returns {Promise<void>}
 */
export async function reviewIncoming(id, choice, { parse } = {}) {
  const d = current(id);
  if (!d?.review) return;
  if (parse) return receive(id, { [id]: choice }, { parse });
  const review = d.review;
  state().updateDocument(id, { rejectingLine: true });
  const pending = (inlineActions.get(id) ?? Promise.resolve())
    .then(async () => {
      if (current(id)?.review?.disk !== review.disk) return;
      if (current(id).review.loading) await schedule(id);
      for (const part of Array.isArray(choice) ? choice : [choice]) {
        if (current(id)?.review?.disk !== review.disk) return;
        await rejectChange(id, part);
      }
    })
    .finally(() => {
      if (inlineActions.get(id) !== pending) return;
      inlineActions.delete(id);
      state().updateDocument(id, { rejectingLine: false });
    });
  inlineActions.set(id, pending);
  return pending;
}

/** Recomputes review projections after draft edits and view changes
 * @returns {Function} Stops observing the document store
 */
export function startReviewDiff() {
  const sync = () => {
    for (const [id, d] of Object.entries(state().diagrams))
      if (d.review) schedule(id);
  };
  const stop = useDiagramStore.subscribe(sync);
  sync();
  return stop;
}

function resolveChange(review, choice) {
  if (!choice) return null;
  if (choice.kind)
    return review.diff?.actions?.get(choice.kind + ":" + choice.id);
  return review.changes.find(
    (c) => c.id === choice.id && c.fingerprint === choice.fingerprint,
  );
}

function commit(id, review, outcome, decisions) {
  if (current(id)?.review !== review) return;
  startRun(id);
  if (review.removed) return state().removeDiagram(id);
  const { source, type, graph, positioned, error = null, meta } = outcome;
  close(
    id,
    review,
    {
      source,
      text: source,
      type,
      graph,
      positioned,
      error,
      ...meta,
      status: "ready",
    },
    decisions,
  );
}

async function decide(id, accept, choice) {
  const diagram = current(id);
  const review = diagram?.review;
  if (!review || review.deciding || diagram.isSourcePending) return;
  if (!accept && !choice) {
    if (review.loading || !review.changes.length) return;
    const decisions = { ...review.decisions };
    for (const change of review.changes)
      decisions[change.id] = { fingerprint: change.fingerprint, accept: false };
    close(id, review, { discard: !!review.added && !diagram.text }, decisions);
    return;
  }
  if (
    (!canAcceptReview(diagram) && (accept || review.loading || !choice)) ||
    unfinishedEdit(id)
  )
    return;
  if (
    review.diff?.inputs.text !== diagram.text ||
    review.diff?.inputs.graph !== diagram.graph
  ) {
    await schedule(id);
    if (current(id)?.review?.disk === review.disk)
      return decide(id, accept, choice);
    return;
  }
  // Inline document blocks apply exactly their displayed proposals in a
  // single validation pass. Only the explicit conflict UI can take conflicts.
  const block = Array.isArray(choice)
    ? choice.map((c) => resolveChange(review, c))
    : null;
  if (block?.some((c) => !c || c.conflicts.length || c.blockedBy)) return;
  const one = block ? null : resolveChange(review, choice);
  if (!block && choice && (!one || (accept && one.blockedBy))) return;
  // A canvas gesture can include attached items. Only the directly
  // chosen item can resolve a conflict. List and source choices are atomic.
  const related = one?.related ?? choice?.related;
  if (
    related &&
    !choice.kind &&
    ![...review.diff.actions.values()].includes(choice)
  )
    return;
  const selected = review.changes.filter((c) => {
    if (block) return block.includes(c);
    if (one && c.id === one.id) return true;
    if (one && !related?.includes(c.id)) return false;
    return !c.conflicts.length && !c.blockedBy;
  });
  if (!selected.length) return;
  const remaining = review.changes.filter((c) => !selected.includes(c));
  const decisions = { ...review.decisions };
  for (const c of selected)
    decisions[c.id] = { fingerprint: c.fingerprint, accept };
  const bridge = bridgeFor(id);
  const document = diagram.document ?? bridge.document;
  const draft = review.added && !diagram.text ? {} : fileMap(id, diagram.text);
  if (
    !remaining.length &&
    accept &&
    selected.length === review.proposals.length &&
    same(draft, review.base)
  ) {
    commit(id, review, review.incoming, decisions);
    return;
  }
  if (!accept && !remaining.length)
    return close(
      id,
      review,
      { discard: !!review.added && !diagram.text },
      decisions,
    );
  const pending = { ...review, deciding: true };
  state().updateDocument(id, { review: pending });
  try {
    let outcome;
    if (accept && review.removed) return commit(id, pending, {}, decisions);
    if (accept) {
      const files = await apply(bridge, review, draft, selected);
      outcome = await draw(
        id,
        document,
        bridge,
        files,
        review.preview ?? diagram.view,
      );
      if (outcome.error) throw new Error(outcome.error.message);
    }
    if (current(id)?.review !== pending || current(id).text !== diagram.text)
      return;
    if (outcome && !remaining.length)
      return commit(id, pending, outcome, decisions);
    const next = { ...review, decisions, loading: true, changes: remaining };
    state().updateDocument(id, {
      review: next,
      ...(outcome && {
        ...outcome,
        ...outcome.meta,
        text: outcome.source,
        error: null,
        status: "ready",
      }),
    });
    await schedule(id);
  } catch (error) {
    if (current(id)?.review === pending)
      state().updateDocument(id, {
        review,
        error: { kind: "edit", message: error.message },
      });
  } finally {
    if (current(id)?.review === pending) state().updateDocument(id, { review });
  }
}

function decideAndTrack(id, accept, change) {
  const promise = decide(id, accept, change).finally(() => {
    if (decisionsInFlight.get(id) === promise) decisionsInFlight.delete(id);
  });
  decisionsInFlight.set(id, promise);
  return promise;
}

/** Outstanding decision for a document
 * @param {string} id Document id
 * @returns {Promise|undefined}
 */
export const whenDecided = (id) => decisionsInFlight.get(id);
/** Accepts all independent proposals
 * @param {string} id Document id
 * @returns {Promise<void>}
 */
export const acceptReview = (id) => decideAndTrack(id, true);
/** Keeps the draft
 * @param {string} id Document id
 * @returns {Promise<void>}
 */
export const rejectReview = (id) => decideAndTrack(id, false);
/** Takes one proposal across all views
 * @param {string} id Document id
 * @param {Object|Object[]} change Proposal, inline block or drawn item
 * @returns {Promise<void>}
 */
export const acceptChange = (id, change) => decideAndTrack(id, true, change);
/** Records a rejection against this version of a proposal
 * @param {string} id Document id
 * @param {Object} change Proposal or drawn item
 * @returns {Promise<void>}
 */
export const rejectChange = (id, change) => decideAndTrack(id, false, change);
