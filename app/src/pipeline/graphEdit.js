// The context starts with type, graph, command, preferredEngine and parse.
// applyCommand replaces graph with the edited graph.
// serializeGraph replaces type and graph with source.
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
    source: serialize(ctx.type, ctx.graph),
    preferredEngine: ctx.preferredEngine,
    parse: ctx.parse,
  };
}
