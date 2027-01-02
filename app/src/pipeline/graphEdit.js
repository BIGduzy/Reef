// The bridge applies one command to the last valid source. The same source
// pipeline validates and lays out its result before the store sees it.
import { patched, buffer, fileMap } from "./documents";
import { editSource } from "./editSource";
import { stop } from "./runPipeline";

export const graphEdit = [applyCommand, ...editSource];

async function applyCommand(ctx) {
  const { bridge, document, view, type, graph, text, command } = ctx;
  const files = fileMap(document.id, text);
  const result = await bridge.edit({ files, view, type, graph, command });
  if (result.refused)
    return stop({ error: { kind: "edit", message: result.refused } });
  const source = buffer(document, patched(files, result));
  return {
    source,
    preferredEngines: ctx.preferredEngines,
    parse: (value) => ctx.parse(value, result.ids),
    signal: ctx.signal,
  };
}
