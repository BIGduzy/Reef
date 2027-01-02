// The context starts with source, preferredEngines, parse, the diagram type (if any) to lay the text
// out as, and the signal (if any) that gives the run up. With strictLayout the preferred engine
// is required. An optional runProgram runs an external engine directly.
// parseSource adds type and graph, and stops with a parse error.
// findLayoutEngine adds engine. It stops without positions for a diagram type that Reef has no graph
// of, and stops with a layout error when the graph can't be laid out.
// layOutGraph returns source, type, graph and positioned, and stops with a layout error. When only
// the preferred engine fails and fallback is allowed, the default engine of the graph supplies
// positions.
import { canSerialize } from "../domain/mermaid";
import { graphChecks } from "../domain/graphChecks";
export { defaultParse } from "./mermaidBridge";
import {
  DEFAULT_ENGINES,
  engineNameFor,
  layoutEngineFor,
  layOut,
} from "../domain/layout";
import { drawnSizes } from "../domain/geometry/drawnGeometry";
import { runLayoutProgram } from "./layoutPrograms";
import { stop } from "./runPipeline";

// Steps that lay a parsed diagram out.
export const layoutSteps = [findLayoutEngine, layOutGraph];

// Steps that turn source text into a parsed and laid out diagram.
export const editSource = [parseSource, ...layoutSteps];

async function parseSource(ctx) {
  const parsed = await ctx.parse(ctx.source);
  const issues = parsed.graphModel ? graphChecks(parsed.graphModel) : [];
  if (issues.length)
    return stop({
      error: {
        kind: "parse",
        message: issues.map((e) => e.message).join("\n"),
        diagnostics: issues,
      },
    });
  if (parsed.error)
    return stop({
      error: {
        kind: "parse",
        message: parsed.error,
        ...(parsed.diagnostics?.length > 1 && {
          diagnostics: parsed.diagnostics,
        }),
      },
    });
  return {
    source: ctx.source,
    type: ctx.type ?? parsed.type,
    meta: {
      views: parsed.views,
      view: parsed.view,
      can: parsed.can,
      diagnostics: parsed.diagnostics,
    },
    graph: parsed.graphModel,
    preferredEngines: ctx.preferredEngines,
    strictLayout: ctx.strictLayout,
    runProgram: ctx.runProgram,
    signal: ctx.signal,
  };
}

function findLayoutEngine(ctx) {
  // Any graph can be laid out, so only a diagram type without one isn't.
  const hasGraph = !!ctx.graph?.can || canSerialize(ctx.type);
  if (!hasGraph && !ctx.strictLayout)
    return stop({
      source: ctx.source,
      type: ctx.type,
      meta: ctx.meta,
      graph: ctx.graph,
      positioned: null,
    });
  const engine = layoutEngineFor(ctx.graph, ctx.preferredEngines);
  if (!hasGraph || !engine) {
    const name = engineNameFor(ctx.graph, ctx.preferredEngines);
    return stop(layoutError(ctx, `No ${name} layout for ${ctx.type} diagrams`));
  }
  if (!ctx.graph)
    return stop(layoutError(ctx, `This text isn't a ${ctx.type} diagram`));
  return {
    source: ctx.source,
    type: ctx.type,
    meta: ctx.meta,
    graph: ctx.graph,
    engine,
    strictLayout: ctx.strictLayout,
    runProgram: ctx.runProgram,
    signal: ctx.signal,
  };
}

async function layOutGraph(ctx) {
  const { engine, runProgram = runLayoutProgram } = ctx;
  // The positioned model says which engine it was made for.
  const laidOut = async (by) => ({
    source: ctx.source,
    type: ctx.type,
    meta: ctx.meta,
    graph: ctx.graph,
    positioned: {
      ...(await layOut(by, ctx.graph, drawnSizes(ctx.graph), {
        run: (graph) => runProgram(by.name, graph, { signal: ctx.signal }),
      })),
      engine: engine.name,
    },
  });
  try {
    return await laidOut(engine);
  } catch (error) {
    const reason = error.message ?? String(error);
    // Nothing waits for the result of a run that was given up.
    if (ctx.strictLayout || ctx.signal?.aborted)
      return stop(layoutError(ctx, reason));
    const fallback = layoutEngineFor(ctx.graph, DEFAULT_ENGINES);
    if (fallback === engine) return stop(layoutError(ctx, reason));
    // The diagram is still shown, and the change that is laid out isn't lost.
    const message = `${engine.label} can't lay this diagram out, so ${fallback.label} did. ${reason}`;
    try {
      return { ...(await laidOut(fallback)), ...layoutError(ctx, message) };
    } catch {
      return stop(layoutError(ctx, reason));
    }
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
  return { error: { kind: "layout", message } };
}
