// Mermaid's syntax tree contains every occurrence of a node and every edge
// in a chain. Keep the references distinct from declarations so a newly
// added arrow doesn't take ownership of an endpoint declared on another line.
function lineNumbers(source) {
  const starts = [0];
  for (let i = 0; i < source.length; i++)
    if (source[i] === "\n") starts.push(i + 1);
  return (offset) => {
    let low = 0;
    let high = starts.length;
    while (low + 1 < high) {
      const mid = Math.floor((low + high) / 2);
      if (starts[mid] <= offset) low = mid;
      else high = mid;
    }
    return { line: low, start: starts[low] };
  };
}

/**
 * Index drawn Mermaid items by their occurrences in the original text
 *
 * @param {string} source Unmodified Mermaid input
 * @param {Object} parsed Mermaid syntax tree and model
 * @param {Object} graph Graph extracted from this exact parse
 * @returns {Map<string, Object[]>}
 */
export function sourceLocations(source, { ast, model }, graph) {
  const locations = new Map();
  const lineOf = lineNumbers(source);
  const relations = new Map();
  // Class and C4 extractors give relations their Reef ids in model order.
  // Flowcharts carry the exact edge id on each expanded syntax node.
  for (const [i, relation] of (model.relations ?? []).entries())
    relations.set(relation.ast, graph.edges[i]?.id);
  let transition = 0;
  let idea = 0;
  const visit = (item, owner, inChain) => {
    const { type, range, name, classId, children = [] } = item;
    const add = (kind, id, role = "declaration") => {
      if (!id || !range) return;
      const key = kind + ":" + id;
      if (!locations.has(key)) locations.set(key, []);
      const { line, start } = lineOf(range.start);
      const span = item.linkRange ?? range;
      const token =
        inChain && lineOf(span.end).line === line
          ? [span.start - start, span.end - start]
          : undefined;
      locations.get(key).push({ line, role, token });
    };
    switch (type) {
      case "Node":
        if (item.nodeId) add("node", graph.nodes[idea++]?.id);
        else
          add(
            "node",
            name,
            item.shape || item.className ? "declaration" : "reference",
          );
        break;
      case "Edge":
        add("edge", item.edgeId);
        break;
      case "Transition":
        add("edge", graph.edges[transition++]?.id);
        break;
      case "Relation":
        add("edge", relations.get(item.id));
        break;
      case "Class":
        if (classId) add("node", classId);
        else
          for (const id of item.refs?.slice(0, -1) ?? [])
            add("node", id, "style");
        break;
      case "ClassRef":
        add("node", classId, "reference");
        break;
      case "Member":
        add("node", owner, "member");
        break;
      case "Style":
        for (const id of item.refs ?? []) add("node", id, "style");
        break;
      case "ClassDef":
        for (const id of item.refs ?? []) add("classDef", id);
        break;
      case "Element":
        add("node", item.alias);
        break;
      case "State":
        add("node", name);
        break;
      case "Boundary":
      case "Subgraph":
      case "Namespace":
      case "Composite":
        add("subgraph", item.alias ?? name);
        break;
    }
    const parent = type === "MemberStatement" ? children[0]?.classId : classId;
    const chain =
      type === "Chain" && children.some((child) => child.type === "Edge");
    for (const child of children) visit(child, parent ?? owner, chain);
  };
  for (const statement of ast.children) visit(statement);
  return locations;
}
