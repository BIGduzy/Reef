import {
  lineEdits,
  patchLine,
  reviewLines,
} from "../domain/mermaid/reviewLines";
import { edgesByKey } from "../domain/diff/graphDiff";
import { diffGraphs, EMPTY_GRAPH } from "../domain/diff";
import {
  loadMermaid,
  parse as parseMermaid,
  serialize,
} from "../domain/mermaid";
import { statementKey } from "../domain/mermaid/keptSource";
import { applyEditToGraph } from "../editing/applyEditToGraph";
import { idChanges } from "../editing/idChanges";
import { diagramEditing } from "../editing/diagramEditing";

/**
 * Parses one Mermaid file in the browser
 *
 * @param {string} text Source text
 * @returns {Promise<Object>}
 */
export const defaultParse = async (text) =>
  parseMermaid(text, await loadMermaid());

function drawnChanges(path, before, after) {
  const visual = [];
  const diff = diffGraphs(before, after);
  for (const [plural, marks] of Object.entries(diff.marks)) {
    const kind = plural.slice(0, -1);
    const byId = new Map(
      diff.graph[plural].map((item) => [item.id ?? item.name, item]),
    );
    for (const [shown, mark] of marks) {
      const item = byId.get(shown);
      const old = diff.before[plural].get(shown);
      const id =
        mark === "removed" && kind === "edge"
          ? shown.replace(/^removed:/, "")
          : shown;
      const key = kind + ":" + id;
      const title =
        kind === "edge" ? "edge:" + item.source + "->" + item.target : key;
      visual.push({
        key,
        title,
        mark,
        previous: old ? kind + ":" + (old.id ?? old.name) : key,
        parts: kind === "node" ? diff.parts.nodes.get(id) : null,
        touches:
          kind === "edge"
            ? ["node:" + item.source, "node:" + item.target]
            : item.parent
              ? ["subgraph:" + item.parent]
              : [],
        item: {
          view: path,
          [mark === "removed" ? "before" : "after"]: { kind, id },
        },
      });
    }
  }
  if (before.title !== after.title) {
    const key = "title:" + path;
    visual.push({
      key,
      previous: key,
      title: "Diagram title",
      touches: [],
      mark: !after.title ? "removed" : !before.title ? "added" : "changed",
      item: {
        view: path,
        [after.title ? "after" : "before"]: { kind: "title", id: path },
      },
    });
  }
  return visual;
}

function sourceIndex(ops, field) {
  const byLine = new Map();
  for (const op of ops)
    if (op[field] !== null)
      byLine.set(field === "before" ? op.at : op.next, op);
  return byLine;
}

// Only the parser knows which arrows a grouped or chained statement expands
// to. The statement key is a fallback for diagram types and parsers without
// a syntax tree, never a way to coalesce parallel relations.
function locate(ops, a, b, visual) {
  const before = sourceIndex(ops, "before");
  const after = sourceIndex(ops, "after");
  const drawn = new Map(ops.map((op) => [op, []]));
  for (const change of visual) {
    const candidates = new Map();
    const collect = (index, locations) => {
      for (const { line, role } of locations ?? []) {
        const op = index.get(line);
        if (!op) continue;
        const specific =
          (role === "member" && change.parts?.members) ||
          (role === "style" && change.parts?.style);
        const rank = specific ? 3 : role === "reference" ? 1 : 2;
        if ((candidates.get(op) ?? 0) < rank) candidates.set(op, rank);
      }
    };
    if (change.mark !== "removed") collect(after, b.locations?.get(change.key));
    if (
      change.mark !== "added" &&
      (!change.key.startsWith("edge:") || !candidates.size)
    ) {
      collect(before, a.locations?.get(change.previous));
    } else if (
      change.mark === "changed" &&
      [...candidates.keys()].every((op) => op.before === null)
    ) {
      // A moved and relabelled arrow has two source operations. Its canvas
      // gesture needs both, while each source row retains its own choice.
      const removed = a.locations
        ?.get(change.previous)
        ?.filter(({ line }) => before.get(line)?.after === null);
      collect(before, removed);
    }
    if (!candidates.size) {
      for (const op of ops)
        if (
          [op.before, op.after].some(
            (line) =>
              line &&
              !/^\s*%%/.test(line) &&
              (change.key.startsWith("title:")
                ? /^\s*title(?:\s*:|\s+)/.test(line)
                : statementKey(line) === change.title),
          )
        )
          candidates.set(op, 1);
      if (candidates.size > 1) candidates.clear();
    }
    if (
      !candidates.size &&
      ops.length === 1 &&
      !change.key.startsWith("title:")
    )
      candidates.set(ops[0], 1);
    const best = Math.max(...candidates.values());
    for (const [op, rank] of candidates)
      if (rank === best) drawn.get(op).push(change);
  }
  return drawn;
}

// A chain can change several independent nodes and arrows on one line.
// Only split it when the exact syntax ranges account for every changed byte.
// A grouped arrow shared by several edges still has only one source range.
function chainParts(op, refs, a, b) {
  const whole = [{ op, refs }];
  if (!op.before || !op.after || !refs.length) return whole;
  const token = (parsed, key, line) => {
    const matches = parsed.locations
      ?.get(key)
      ?.filter((loc) => loc.line === line && loc.token);
    if (matches?.length === 1) return matches[0].token;
  };
  const parts = new Map();
  for (const ref of refs) {
    if (ref.mark !== "changed") return whole;
    const old = token(a, ref.previous, op.at);
    const next = token(b, ref.key, op.next);
    if (!old || !next) return whole;
    const [start, end] = old;
    const value = op.after.slice(...next);
    if (!parts.has(start))
      parts.set(start, {
        op: { ...op, patch: { start, end, value } },
        refs: [],
      });
    const part = parts.get(start);
    if (part.op.patch.end !== end || part.op.patch.value !== value)
      return whole;
    part.refs.push(ref);
  }
  const split = [...parts.values()].sort(
    (x, y) => x.op.patch.start - y.op.patch.start,
  );
  const patches = split.map((part) => part.op.patch);
  return patchLine(op.before, patches) === op.after ? split : whole;
}

function sourceChanges(path, before, after, a, b, visual) {
  const ops = lineEdits(before, after);
  const drawn = locate(ops, a, b, visual);
  const ids = new Map();
  const starts = [0];
  for (const match of before.matchAll(/\n/g)) starts.push(match.index + 1);
  const partsByLine = ops.flatMap((op) => chainParts(op, drawn.get(op), a, b));
  const changes = partsByLine.map(({ op, refs }) => {
    const { at, before, after, patch } = op;
    const mark =
      before === null ? "added" : after === null ? "removed" : "changed";
    const key = statementKey(before ?? after);
    const primary = refs.find((ref) => ref.title === key) ?? refs[0];
    const title =
      primary?.title ?? "Source line " + ((after === null ? at : op.next) + 1);
    // Replacements belong to the original line. Insertions at the same
    // point need distinct identities even after one of them is accepted.
    const anchor =
      before === null
        ? "insert:" + at + ":" + after
        : "line:" + at + (patch ? "@" + patch.start : "");
    const name = primary?.key.startsWith("edge:")
      ? title + ":" + anchor
      : primary && primary.title === key && !primary.parts?.members
        ? key
        : anchor;
    const count = ids.get(name) ?? 0;
    ids.set(name, count + 1);
    const id = count ? name + "#" + (count + 1) : name;
    const parts = [
      {
        name: "line " + (at + 1),
        before: patch ? before.slice(patch.start, patch.end) : before,
        after: patch ? patch.value : after,
      },
    ];
    const nodes = refs.filter((ref) => !ref.key.startsWith("edge:"));
    const touches = new Set(refs.flatMap((ref) => ref.touches));
    const removes = nodes
      .filter((ref) => ref.mark === "removed")
      .map((ref) => ref.key);
    const provides = nodes
      .filter((ref) => ref.mark === "added" && ref.key === key)
      .map((ref) => ref.key);
    return {
      id,
      title,
      mark,
      paths: [path],
      line: (after === null ? at : op.next) + 1,
      parts,
      items: refs.map((ref) => ref.item),
      touches: [...touches],
      removes,
      provides,
      spans:
        before === null
          ? []
          : [
              [
                starts[at] + (patch?.start ?? 0),
                starts[at] + (patch?.end ?? before.length),
              ],
            ],
      op,
      fingerprint: JSON.stringify(parts),
    };
  });
  // An endpoint removed along with its last use would reappear implicitly
  // if just the declaration were kept. Track both sides for conflict checks.
  const providers = new Map(
    changes.flatMap((c) => c.provides.map((id) => [id, c])),
  );
  const removed = new Set(changes.flatMap((c) => c.removes));
  for (const change of changes) {
    if (
      !change.items.some((item) => (item.before ?? item.after).kind === "edge")
    )
      continue;
    for (const key of change.touches) {
      const node = providers.get(key);
      if (node && node !== change)
        node.touches.push(...change.touches.filter((other) => other !== key));
      if (change.mark === "removed" && removed.has(key))
        change.removes.push(key);
    }
  }
  return changes;
}

// Parallel edge ids are local to a parse. Re-index the projection after an
// earlier rejection, and relate removed edge ids to the current draft.
function canvasItems(changes, shown, before, draft, incoming, path) {
  const edges = edgesByKey(before.edges, draft.edges);
  const draftId = new Map(
    [...edges.base].map(([key, edge]) => [
      edge.id,
      edges.incoming.get(key)?.id,
    ]),
  );
  const projected = new Map(shown.map((c) => [c.id, c]));
  const groups = new Map();
  for (const change of changes) {
    const current = projected.get(change.id);
    if (!current || current.fingerprint !== change.fingerprint) continue;
    for (const item of current.items) {
      const ref = item.after ?? item.before;
      if (item.view !== path || !ref) continue;
      const key =
        !item.after && ref.kind === "edge"
          ? "edge:removed:" + draftId.get(ref.id)
          : ref.kind + ":" + ref.id;
      if (!groups.has(key)) groups.set(key, new Set());
      groups.get(key).add(change);
    }
  }
  const marks = diffGraphs(before, incoming).marks;
  const visible = new Set();
  for (const [plural, items] of Object.entries(marks))
    for (const [id, mark] of items) {
      const key =
        plural === "edges" && mark === "removed"
          ? "edge:removed:" + draftId.get(id.slice("removed:".length))
          : plural.slice(0, -1) + ":" + id;
      visible.add(key);
    }
  // An endpoint and its standalone incident arrows share one gesture on
  // the canvas. Source rows and the change list keep the individual ids.
  for (const [key, choices] of groups) {
    if (!key.startsWith("edge:") || choices.size !== 1) continue;
    const [edge] = choices;
    if (edge.mark === "changed" || edge.items.length !== 1) continue;
    for (const end of edge.touches) {
      const node = groups.get(end);
      if (!node || marks.nodes.get(end.slice("node:".length)) !== edge.mark)
        continue;
      node.add(edge);
      groups.delete(key);
      break;
    }
  }
  const actions = new Map();
  for (const [key, group] of groups) {
    const [first, ...rest] = group;
    if ([...group].some((c) => c.blockedBy || c.conflicts.length)) continue;
    actions.set(
      key,
      rest.length ? { ...first, related: rest.map((c) => c.id) } : first,
    );
  }
  return { actions, visible };
}

/**
 * A file, a document and its only view share a name in standalone Reef
 *
 * @param {string} path Relative file name
 * @param {Function} [parse] Mermaid parser
 * @returns {Object} Document operations
 */
export function mermaidBridge(path, parse = defaultParse) {
  const cache = new Map();
  const read = (text) => {
    if (text === undefined) return { graphModel: EMPTY_GRAPH };
    if (!cache.has(text)) {
      if (cache.size >= 6) cache.delete(cache.keys().next().value);
      cache.set(text, Promise.resolve(parse(text)));
    }
    return cache.get(text);
  };
  const diff = async ({ before, after }) => {
    const from = before[path],
      to = after[path];
    if (from === to) return [];
    const a = await read(from),
      b = await read(to);
    const visual = drawnChanges(
      path,
      a.graphModel ?? EMPTY_GRAPH,
      b.graphModel ?? EMPTY_GRAPH,
    );
    if (
      from === undefined ||
      to === undefined ||
      a.type !== b.type ||
      a.error ||
      b.error
    )
      return [
        {
          id: "file",
          wholeFile: true,
          mark:
            from === undefined
              ? "added"
              : to === undefined
                ? "removed"
                : "changed",
          title: path,
          paths: [path],
          parts: [{ name: "file", before: from ?? null, after: to ?? null }],
          items: visual.map((c) => c.item),
          needs: [],
          fingerprint: JSON.stringify([to]),
        },
      ];
    return sourceChanges(path, from, to, a, b, visual);
  };
  return {
    document: {
      id: path,
      title: path,
      paths: [path],
      readOnly: {},
      can: { text: true },
    },
    views: () => [{ id: path, title: path }],
    async validate({ files }) {
      const parsed = await read(files[path]);
      return parsed.error ? [{ message: parsed.error, severity: "error" }] : [];
    },
    async graph({ files }) {
      const { type, graphModel: graph } = await read(files[path]);
      return { type, graph };
    },
    edit({ files, graph, type, command }) {
      const edited = applyEditToGraph(graph, command);
      return {
        files: [{ path, text: serialize(type, edited, files[path]) }],
        ids: idChanges(graph, edited, diagramEditing(type)),
      };
    },
    diff,
    async canvasReview({ base, disk, draft, incoming, changes }) {
      const shown =
        incoming.text === disk[path]
          ? changes
          : await diff({ before: base, after: { [path]: incoming.text } });
      const parsed = await read(base[path]);
      return canvasItems(
        changes,
        shown,
        parsed.graphModel ?? EMPTY_GRAPH,
        draft,
        incoming.graph ?? EMPTY_GRAPH,
        path,
      );
    },
    async apply({ base, from, into, changes }) {
      const proposed = await diff({ before: base, after: from });
      const selected = proposed.filter((c) =>
        changes.some(
          (s) =>
            s.id === c.id &&
            (!s.fingerprint || s.fingerprint === c.fingerprint),
        ),
      );
      if (selected.length !== changes.length)
        return { refused: "The proposal changed" };
      if (!selected.length) return { files: [] };
      let text;
      if (
        selected[0].id === "file" ||
        (selected.length === proposed.length && into[path] === base[path])
      )
        text = from[path] ?? null;
      else {
        const human =
          into[path] !== base[path] && selected.some((c) => c.op.patch)
            ? await diff({ before: base, after: into })
            : [];
        const projection = reviewLines(
          base[path],
          into[path],
          proposed,
          selected,
          human,
        );
        if (projection.rows.some((row) => row.ambiguous))
          return {
            refused:
              "The draft rewrote this statement. Resolve its labels in source.",
          };
        text = projection.text;
      }
      return { files: [{ path, text }] };
    },
  };
}
