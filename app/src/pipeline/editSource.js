// The context starts with source, preferredEngine, parse and the diagram type (if any) to lay
// the text out as.
// parseSource adds type and graph, and stops with a parse error.
// findLayoutEngine adds engine. It stops without positions for a diagram type that isn't laid
// out, and stops with a layout error when the graph can't be laid out.
// layOutGraph returns source, type, graph and positioned, and stops with a layout error.
import { loadMermaid, parse as parseMermaid } from "../domain/mermaid";
import { layoutEnginesFor } from "../domain/layout";
import { drawnSizes } from "../domain/geometry/drawnGeometry";
import { stop } from "./runPipeline";

// Steps that lay a parsed diagram out.
export const layoutSteps = [findLayoutEngine, layOutGraph];

// Steps that turn source text into a parsed and laid out diagram.
export const editSource = [parseSource, ...layoutSteps];

/**
 * Parses source text with Mermaid
 *
 * Mermaid's parser needs a DOM, so pipelines get the parser passed in and this is the default.
 *
 * @param {string} source Source text to parse
 * @returns {Promise<Object>} Diagram type, graph model and error (if any)
 */
export const defaultParse = async (source) =>
  parseMermaid(source, await loadMermaid());

async function parseSource(ctx) {
  const parsed = await ctx.parse(ctx.source);
  if (parsed.error)
    return stop({
      error: { kind: "parse", message: parsed.error, source: ctx.source },
    });
  return {
    source: ctx.source,
    type: ctx.type ?? parsed.type,
    graph: parsed.graphModel,
    preferredEngine: ctx.preferredEngine,
  };
}

function findLayoutEngine(ctx) {
  const engines = layoutEnginesFor(ctx.type);
  if (!engines)
    return stop({
      source: ctx.source,
      type: ctx.type,
      graph: ctx.graph,
      positioned: null,
    });
  if (!ctx.graph)
    return stop(layoutError(ctx, `This text isn't a ${ctx.type} diagram`));
  const engine = engines[ctx.preferredEngine];
  if (!engine)
    return stop(
      layoutError(
        ctx,
        `No ${ctx.preferredEngine} layout for ${ctx.type} diagrams`,
      ),
    );
  return { source: ctx.source, type: ctx.type, graph: ctx.graph, engine };
}

function layOutGraph(ctx) {
  try {
    return {
      source: ctx.source,
      type: ctx.type,
      graph: ctx.graph,
      positioned: ctx.engine.layout(ctx.graph, drawnSizes(ctx.graph)),
    };
  } catch (error) {
    return stop(layoutError(ctx, error.message ?? String(error)));
  }
}

/**
 * Outcome of a run that couldn't lay out its graph
 *
 * @param {Object} ctx Context of the run
 * @param {string} message Error message
 * @returns {Object}
 */
function layoutError(ctx, message) {
  return { error: { kind: "layout", message, source: ctx.source } };
}
