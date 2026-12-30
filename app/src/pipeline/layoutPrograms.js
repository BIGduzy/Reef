import { useConfigStore } from "../stores/configStore";
import { useDiagramStore } from "../stores/diagramStore";
import { serverRequest } from "./serverRequest";

/**
 * Layout engines that run outside the browser, through the local Reef server
 */
export const serverPrograms = {
  /**
   * Names of the engines the server can run
   *
   * @returns {Promise<string[]>}
   */
  engines: async () => (await serverRequest("/api/layout")).engines,

  /**
   * Lays a graph out, and rejects with the reason when the engine can't
   *
   * @param {string} engine Name of the engine
   * @param {Object} graph Graph in the form the engine takes
   * @param {Object} [options]
   * @param {AbortSignal} [options.signal] Stops the engine (if any)
   * @returns {Promise<Object>} The graph laid out, in the form the engine gives
   */
  run: (engine, graph, { signal } = {}) =>
    serverRequest(`/api/layout/${engine}`, {
      method: "POST",
      body: graph,
      signal,
    }),
};

// Engines the app runs. Tests use stand-ins instead.
let programs = serverPrograms;

// Layouts made before, by engine and graph, with the oldest first. An edit that changes no size and
// no relation, such as a color, gives the same graph and so the same layout.
const made = new Map();
const MOST_KEPT = 30;

/**
 * Makes the app run other layout engines, such as stand-ins in a test
 *
 * @param {Object} replacement Engines with the same functions as serverPrograms
 * @returns {void}
 */
export function setLayoutPrograms(replacement) {
  programs = replacement;
  made.clear();
}

/**
 * Finds out which layout engines that run outside the browser can be used
 *
 * Without an answer there are none, and the engines in the browser still work.
 *
 * @returns {Promise<void>}
 */
export async function findLayoutPrograms() {
  const engines = await programs.engines().catch(() => []);
  useConfigStore.getState().setLayoutPrograms(engines);
}

/**
 * Lays a graph out with an engine that runs outside the browser
 *
 * A graph that was laid out before gets the same layout right away.
 *
 * @param {string} engine Name of the engine
 * @param {Object} graph Graph in the form the engine takes
 * @param {Object} [options]
 * @param {AbortSignal} [options.signal] Stops the engine (if any)
 * @returns {Promise<Object>} The graph laid out, in the form the engine gives
 */
export async function runLayoutProgram(engine, graph, { signal } = {}) {
  signal?.throwIfAborted();
  const key = `${engine} ${JSON.stringify(graph)}`;
  const { startLayout, finishLayout } = useDiagramStore.getState();
  let laidOut = made.get(key);
  if (!laidOut) {
    startLayout();
    try {
      laidOut = await programs.run(engine, graph, { signal });
    } finally {
      finishLayout();
    }
  }
  made.delete(key);
  made.set(key, laidOut);
  if (made.size > MOST_KEPT) made.delete(made.keys().next().value);
  return laidOut;
}
