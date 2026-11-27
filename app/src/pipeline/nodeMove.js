import { applyEditToGraph } from "../editing/applyEditToGraph";
import { newStepPlacements, nodeMoves } from "../editing/rules/nodeMoves";
import { useConfigStore } from "../stores/configStore";
import { layoutSteps } from "./editSource";
import { runPipeline } from "./runPipeline";

/**
 * Each edit command applied to a graph and laid out, so the diagram after it can be shown
 *
 * A command whose graph can't be laid out is left out.
 *
 * @param {Object} options
 * @param {string} options.type Diagram type
 * @param {Object} options.graph Graph model to apply the commands to
 * @param {Object[]} options.commands Edit commands, each applied on its own
 * @returns {Promise<{command: Object, graph: Object, positioned: Object}[]>}
 */
export async function layoutCommands({ type, graph, commands }) {
  const preferredEngine = useConfigStore.getState().layoutEngine;
  const laidOut = await Promise.all(
    commands.map(async (command) => {
      const edited = applyEditToGraph(graph, command);
      const outcome = await runPipeline(layoutSteps, {
        type,
        graph: edited,
        preferredEngine,
      });
      return outcome.positioned
        ? { command, graph: edited, positioned: outcome.positioned }
        : null;
    }),
  );
  return laidOut.filter(Boolean);
}

/**
 * Every place a drag of a node can lead to, each laid out as the diagram would look after it
 *
 * The first place is where the node is now, with the diagram as it is.
 *
 * @param {Object} options
 * @param {string} options.type Diagram type
 * @param {Object} options.graph Graph model the node is in
 * @param {Object} options.positioned Positional model of the graph as it is
 * @param {string} options.nodeId Node that is dragged
 * @returns {Promise<{command: Object|null, graph: Object, positioned: Object}[]>}
 */
export async function layoutNodeMoves({ type, graph, positioned, nodeId }) {
  const moves = await layoutCommands({
    type,
    graph,
    commands: nodeMoves(graph, nodeId),
  });
  return [{ command: null, graph, positioned }, ...moves];
}

/**
 * Every place a new step after a node can go, each laid out
 *
 * @param {Object} options
 * @param {string} options.type Diagram type
 * @param {Object} options.graph Graph model the step is added to
 * @param {string} options.source Node the step comes after
 * @param {string} options.id Id the new step gets
 * @returns {Promise<{command: Object, graph: Object, positioned: Object}[]>}
 */
export function layoutNewSteps({ type, graph, source, id }) {
  return layoutCommands({
    type,
    graph,
    commands: newStepPlacements(graph, source, id),
  });
}
