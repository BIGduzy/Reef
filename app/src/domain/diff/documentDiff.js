const removed = (c) => c.removes ?? (c.mark === "removed" ? [c.id] : []);
const required = (c) => [c.id, ...(c.needs ?? []), ...(c.touches ?? [])];
const depends = (a, b) => removed(a).some((id) => required(b).includes(id));
const sharesFile = (a, b) => a.paths.some((path) => b.paths.includes(path));

function conflict(a, b) {
  if (depends(a, b) || depends(b, a)) return true;
  if (a.provides?.some((id) => b.provides?.includes(id))) return true;
  if (!sharesFile(a, b)) return false;
  if (a.wholeFile || b.wholeFile) return true;
  if (a.id !== b.id)
    return (
      a.spans?.some(([start, end]) =>
        b.spans?.some(([other, last]) => start < last && other < end),
      ) ?? false
    );
  if (a.mark !== b.mark || a.mark !== "changed") return true;
  return a.parts.some((x) =>
    b.parts.some((y) => x.name === y.name && x.after !== y.after),
  );
}

/** Undecided proposals compared to edits from the same base
 * @param {Object[]} proposals Changes on disk
 * @param {Object[]} human Changes in the draft
 * @param {Object} decisions Prior decisions by id and fingerprint
 * @returns {Object[]} Remaining proposals and their conflicts
 */
export function pendingChanges(proposals, human, decisions) {
  const remaining = [];
  for (const proposal of proposals) {
    if (decisions[proposal.id]?.fingerprint === proposal.fingerprint) continue;
    if (
      human.some(
        (c) => c.id === proposal.id && c.fingerprint === proposal.fingerprint,
      )
    )
      continue;
    const conflicts = human.filter((c) => conflict(proposal, c));
    remaining.push({ ...proposal, conflicts });
  }
  return remaining;
}

/** Changes represented by items in the selected view
 * @param {Object[]} changes Remaining proposals
 * @param {string} view Selected view
 * @returns {Map} Change by displayed item key
 */
export function itemChanges(changes, view) {
  const actions = new Map();
  for (const change of changes)
    for (const item of change.items) {
      if (item.view !== view) continue;
      const ref = item.after ?? item.before;
      if (!ref) continue;
      const key =
        ref.kind +
        ":" +
        (!item.after && ref.kind === "edge" ? "removed:" : "") +
        ref.id;
      if (!actions.has(key)) actions.set(key, change);
    }
  return actions;
}
