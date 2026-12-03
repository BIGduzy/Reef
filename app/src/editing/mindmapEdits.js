import {
  BRANCH,
  branchIds,
  SECTION_COUNT,
  freeId,
  isMindmapNode,
  MINDMAP_NODE_TYPES,
  mindmapNodeId,
  mindmapTree,
  plainText,
} from "../domain/mindmap";

/**
 * Graph with each branch's id made from its ends again, after an edit changed a node's id
 *
 * @param {Object} graph Graph model of a mindmap
 * @returns {Object}
 */
function withBranchIds(graph) {
  return {
    ...graph,
    edges: graph.edges.map((e) =>
      e.relation === BRANCH ? { ...e, id: `B_${e.source}_${e.target}` } : e,
    ),
  };
}

/**
 * Graph with a node's id changed everywhere, in the node and in its branches
 *
 * @param {Object} graph Graph model of a mindmap
 * @param {string} from Id the node has
 * @param {string} to Id the node gets
 * @returns {Object}
 */
function withNodeId(graph, from, to) {
  if (from === to) return graph;
  const renamed = (id) => (id === from ? to : id);
  return withBranchIds({
    ...graph,
    nodes: graph.nodes.map((n) => (n.id === from ? { ...n, id: to } : n)),
    edges: graph.edges.map((e) => ({
      ...e,
      source: renamed(e.source),
      target: renamed(e.target),
    })),
  });
}

/**
 * Graph with a node of a mindmap changed, and its id made to fit its node type and label again
 *
 * @param {Object} graph Graph model of a mindmap
 * @param {string} id Node to change
 * @param {Object} fields Fields to set on the node
 * @returns {Object}
 */
function withChangedNode(graph, id, fields) {
  const node = graph.nodes.find((n) => n.id === id);
  const changed = { ...node, ...fields };
  const others = graph.nodes.filter((n) => n.id !== id).map((n) => n.id);
  const nextId = mindmapNodeId(changed.type, changed.label, id, others);
  return withNodeId(
    {
      ...graph,
      nodes: graph.nodes.map((n) => (n.id === id ? changed : n)),
    },
    id,
    nextId,
  );
}

/**
 * Where in the order of the nodes a branch goes to become a node's child at a place among its
 * children
 *
 * The nodes of a mindmap are in the order its text writes them, each node's branch after it.
 *
 * @param {Object} graph Graph model of a mindmap
 * @param {string} parent Node the branch goes under
 * @param {number} index Place among the parent's children, past the end for the last
 * @returns {number} Index in the graph's nodes to insert the branch at
 */
function insertionIndex(graph, parent, index) {
  const { childrenOf } = mindmapTree(graph);
  const children = childrenOf(parent);
  const ids = graph.nodes.map((n) => n.id);
  if (index < children.length) return ids.indexOf(children[index]);
  const branch = branchIds(graph, parent);
  return ids.indexOf(branch.at(-1)) + 1;
}

/**
 * Graph with a branch moved under another node, at a place among its children
 *
 * @param {Object} graph Graph model of a mindmap
 * @param {{node: string, parent: string, index: number}} command Branch to move, where to
 * @returns {Object}
 */
function moveBranch(graph, { node, parent, index }) {
  const block = new Set(branchIds(graph, node));
  if (block.has(parent)) return graph;
  const rest = {
    ...graph,
    nodes: graph.nodes.filter((n) => !block.has(n.id)),
    edges: graph.edges.filter((e) => e.target !== node),
  };
  const at = insertionIndex(rest, parent, index);
  const moved = graph.nodes.filter((n) => block.has(n.id));
  return withBranchIds({
    ...graph,
    nodes: [...rest.nodes.slice(0, at), ...moved, ...rest.nodes.slice(at)],
    edges: [
      ...rest.edges,
      {
        id: "",
        source: parent,
        target: node,
        relation: BRANCH,
        label: null,
      },
    ],
  });
}

/**
 * Graph with a new node under a node of a mindmap, at a place among its children
 *
 * @param {Object} graph Graph model of a mindmap
 * @param {Object} command The parent as `source`, and the new node's `id`, `fields` and `index` (if
 * any)
 * @returns {Object}
 */
function addChild(graph, { source, id: wish, fields = {}, index }) {
  const label = fields.label ?? "New idea";
  const type = fields.type ?? MINDMAP_NODE_TYPES.Plain;
  const taken = graph.nodes.map((n) => n.id);
  const id = mindmapNodeId(
    type,
    label,
    wish ?? freeId(taken, plainText(label)),
    taken,
  );
  const node = {
    id,
    label,
    type,
    role: null,
    core: false,
    icon: null,
    classes: null,
    style: null,
    className: null,
    parent: null,
  };
  const at = insertionIndex(graph, source, index ?? Infinity);
  return withBranchIds({
    ...graph,
    nodes: [...graph.nodes.slice(0, at), node, ...graph.nodes.slice(at)],
    edges: [
      ...graph.edges,
      { id: "", source, target: id, relation: BRANCH, label: null },
    ],
  });
}

/**
 * Graph whose section colors stay with the branches of the root after an edit moved, added or
 * deleted some of them
 *
 * Mermaid colors the branches of the root by their place, so a color moves along with its branch.
 * A mindmap colored by depth keeps its colors.
 *
 * @param {Object} before Graph model before the edit
 * @param {Object} after Graph model after the edit
 * @returns {Object}
 */
function withColorsFollowing(before, after) {
  const colors = before.sectionColors ?? {};
  if (before.colorsByDepth || Object.keys(colors).length === 0) return after;
  const tops = (graph) => {
    const tree = mindmapTree(graph);
    return tree.childrenOf(tree.root);
  };
  const was = tops(before);
  const next = { ...(colors.root && { root: colors.root }) };
  tops(after).forEach((id, index) => {
    const color = colors[was.indexOf(id) % SECTION_COUNT];
    if (was.includes(id) && color) next[index % SECTION_COUNT] = color;
  });
  return { ...after, sectionColors: next };
}

/**
 * Graph with an idea given a color of the palette, and with it every idea below it that has the
 * color it had, which follows it
 *
 * An idea with a color of its own, another than its parent's, keeps it, and so does everything
 * below it.
 *
 * @param {Object} graph Graph model of a mindmap
 * @param {string} id Idea to color
 * @param {string|null} className Color of the palette, or null for none
 * @returns {Object}
 */
function recolor(graph, id, className) {
  const { childrenOf } = mindmapTree(graph);
  const classOf = new Map(graph.nodes.map((n) => [n.id, n.className ?? null]));
  const changed = new Set();
  const follow = (current, was) => {
    changed.add(current);
    for (const child of childrenOf(current))
      if (classOf.get(child) === was) follow(child, was);
  };
  follow(id, classOf.get(id));
  return {
    ...graph,
    nodes: graph.nodes.map((n) =>
      changed.has(n.id) ? { ...n, className } : n,
    ),
  };
}

/**
 * Color an idea has (if any)
 *
 * @param {Object} graph Graph model of a mindmap
 * @param {string} id Idea
 * @returns {string|null}
 */
function classOf(graph, id) {
  return graph.nodes.find((n) => n.id === id)?.className ?? null;
}

/**
 * Edits a mindmap command applies (if the command is one of them and is about a mindmap)
 *
 * The commands are these.
 * - `setNodeLabel` sets a node's label. A plain node is named by its text, so its id follows.
 * - `setNodeType` sets a node's shape. A node with a shape needs a plain name as its id.
 * - `setNodeIcon` sets a node's icon, such as `fa fa-book`, or removes it with an empty one.
 * - `addNodeFrom` adds a node under the `source`, at `index` among its children or last.
 * - `moveBranch` moves a node and every node below it under `parent`, at `index` among its
 *   children. A branch can't go under itself.
 * - `deleteNode` deletes a node and every node below it. The root can't be deleted.
 * - `deleteEdge` does nothing, because every node but the root hangs from a branch.
 * - `setNodeClass` gives an idea a color of the palette, or none with null, and every idea below it
 *   that follows it, by having the color it had.
 *
 * A new idea takes its parent's color, and a moved branch that followed its parent follows its new
 * one.
 *
 * Theme colors of the branches of the root stay with their branch when branches are moved, added
 * or deleted. Colors of the palette belong to each idea, as its class.
 *
 * @param {Object} graph Graph model
 * @param {Object} command Edit command
 * @returns {Object|null} The edited graph, or null when the command isn't a mindmap edit
 */
export function applyMindmapEdit(graph, command) {
  const node = (id) => graph.nodes.find((n) => n.id === id);
  switch (command.kind) {
    case "setNodeLabel":
      if (!isMindmapNode(node(command.node))) return null;
      return withChangedNode(graph, command.node, { label: command.label });

    case "setNodeType":
      if (!isMindmapNode(node(command.node))) return null;
      if (!(command.type in MINDMAP_NODE_TYPES)) return graph;
      return withChangedNode(graph, command.node, { type: command.type });

    case "setNodeIcon":
      if (!isMindmapNode(node(command.node))) return null;
      return withChangedNode(graph, command.node, {
        icon: command.icon.trim() || null,
      });

    case "addNodeFrom": {
      if (!isMindmapNode(node(command.source))) return null;
      const added = addChild(graph, command);
      const id = added.edges.at(-1).target;
      return withColorsFollowing(
        graph,
        recolor(added, id, classOf(graph, command.source)),
      );
    }

    case "moveBranch": {
      if (!isMindmapNode(node(command.node))) return null;
      const moved = moveBranch(graph, command);
      if (moved === graph) return graph;
      const parent = mindmapTree(graph).parentOf.get(command.node);
      const followed = classOf(graph, command.node) === classOf(graph, parent);
      return withColorsFollowing(
        graph,
        followed
          ? recolor(moved, command.node, classOf(graph, command.parent))
          : moved,
      );
    }

    case "setNodeClass":
      if (!isMindmapNode(node(command.node))) return null;
      return recolor(graph, command.node, command.className);

    case "deleteNode": {
      if (!isMindmapNode(node(command.node))) return null;
      if (mindmapTree(graph).root === command.node) return graph;
      const gone = new Set(branchIds(graph, command.node));
      return withColorsFollowing(graph, {
        ...graph,
        nodes: graph.nodes.filter((n) => !gone.has(n.id)),
        edges: graph.edges.filter(
          (e) => !gone.has(e.source) && !gone.has(e.target),
        ),
      });
    }

    case "deleteEdge": {
      const edge = graph.edges.find((e) => e.id === command.edge);
      return edge?.relation === BRANCH ? graph : null;
    }

    default:
      return null;
  }
}
