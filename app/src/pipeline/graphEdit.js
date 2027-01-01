// The context starts with type, graph, the diagram's text, command, preferredEngines, parse
// and signal.
// applyCommand replaces graph with the edited graph.
// serializeGraph replaces type, graph and text with source, keeping the text's comments.
// The editSource steps then parse and lay out that source.
import { serialize } from "../domain/mermaid";
import { applyEditToGraph } from "../editing/applyEditToGraph";
import { editSource } from "./editSource";

// Steps that apply an edit command, write the diagram back as source text and parse and lay it
// out again.
export const graphEdit = [applyCommand, serializeGraph, ...editSource];

function applyCommand(ctx) {
  return { ...ctx, graph: applyEditToGraph(ctx.graph, ctx.command) };
}

function serializeGraph(ctx) {
  return {
    source: serialize(ctx.type, ctx.graph, ctx.text),
    preferredEngines: ctx.preferredEngines,
    parse: ctx.parse,
    signal: ctx.signal,
  };
}
