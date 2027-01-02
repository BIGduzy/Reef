import { mermaidBridge } from "./mermaidBridge";
import { serverRequest } from "./serverRequest";
import { useDiagramStore } from "../stores/diagramStore";

/** A document's bridge, scoped to this project and parser
 * @param {string} id Document id
 * @param {Function} [parse] Source parser override
 * @returns {Object}
 */
export function bridgeFor(id, parse) {
  const d = useDiagramStore.getState().diagrams[id];
  return d?.bridge && !parse ? d.bridge : mermaidBridge(id, parse);
}

/** Client for a trusted bridge chosen at startup
 * @param {Function} [request] Request transport
 * @returns {Object} Document operations
 */
export function remoteBridge(request = serverRequest) {
  const call = (method, params) =>
    request("/api/bridge", { method: "POST", body: { method, params } });
  return Object.fromEntries(
    ["views", "graph", "validate", "edit", "diff", "apply"].map((name) => [
      name,
      (params) => call(name, params),
    ]),
  );
}

/** The document's source files after targeted changes
 * @param {Object} files Current source files
 * @param {Object} result Bridge changes or a refusal
 * @returns {Object}
 */
export function patched(files, result) {
  if (result.refused) throw new Error(result.refused);
  const next = { ...files };
  for (const { path, text } of result.files) {
    if (text === null) delete next[path];
    else next[path] = text;
  }
  return next;
}

/** File set for a document
 * @param {string} id Document name
 * @param {string|Object|null} source Source editor buffer or document sources
 * @returns {Object}
 */
export function fileMap(id, source) {
  return typeof source === "string" ? { [id]: source } : (source ?? {});
}

/** The buffer to present to the editor
 * @param {Object} document Document descriptor
 * @param {Object} files Document sources
 * @returns {Object|string}
 */
export function buffer(document, files) {
  return document.can.text ? (files[document.id] ?? "") : files;
}

/** File changes needed to make one revision match another
 * @param {Object} before Expected files
 * @param {Object} after Desired files
 * @returns {Object[]}
 */
export function fileChanges(before, after) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((path) => before[path] !== after[path])
    .map((path) => ({ path, text: after[path] ?? null }));
}

/** Reads one view while keeping all validation problems
 * @param {Object} bridge Document operations
 * @param {Object} files Source files
 * @param {string} [view] Preferred view
 * @returns {Promise<Object>} Parsed view or diagnostic
 */
export async function readView(bridge, files, view) {
  try {
    const diagnostics = await bridge.validate({ files });
    const errors = diagnostics.filter((d) => d.severity !== "warning");
    if (errors.length)
      return {
        error: errors
          .map(
            (d) =>
              (d.path ? d.path + ":" + (d.line ?? 1) + " " : "") + d.message,
          )
          .join("\n"),
        diagnostics,
      };
    const views = await bridge.views({ files });
    const chosen = views.find((v) => v.id === view) ?? views[0];
    if (!chosen) return { error: "No views to draw", diagnostics };
    const { type, graph, can } = await bridge.graph({ files, view: chosen.id });
    return {
      type,
      graphModel: graph,
      views,
      view: chosen.id,
      can,
      diagnostics,
    };
  } catch (error) {
    return {
      error: error.message,
      diagnostics: [{ message: error.message, severity: "error" }],
    };
  }
}
