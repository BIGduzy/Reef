import { spawn } from "node:child_process";
import express from "express";

// Largest graph that can be sent to be laid out.
const MAX_GRAPH_SIZE = "20mb";
// How long a layout can take before it is given up.
const LAYOUT_TIMEOUT_MS = 60_000;

/**
 * Lays a graph out with the reef-tala program
 *
 * Rejects with the program's reason when it can't lay the graph out, and when the layout takes too
 * long. The program is stopped when the signal aborts.
 *
 * @param {string} program Path of the reef-tala program
 * @param {Object} graph Graph to lay out, as tala/layout.go describes it
 * @param {Object} [options]
 * @param {AbortSignal} [options.signal] Gives the layout up (if any)
 * @param {number} [options.timeout] Milliseconds the layout can take
 * @returns {Promise<string>} The laid out graph as JSON
 */
export function runTala(
  program,
  graph,
  { signal, timeout = LAYOUT_TIMEOUT_MS } = {},
) {
  return new Promise((resolve, reject) => {
    const child = spawn(program, {
      signal,
      timeout,
      killSignal: "SIGKILL",
      windowsHide: true,
    });
    let laidOut = "";
    let reason = "";
    child.stdout.setEncoding("utf8").on("data", (text) => (laidOut += text));
    child.stderr.setEncoding("utf8").on("data", (text) => (reason += text));
    child.once("error", reject);
    child.once("close", (code, killedBy) => {
      if (code === 0) resolve(laidOut);
      else if (killedBy)
        reject(new Error(`TALA took longer than ${timeout / 1000} seconds`));
      // A crash of the program prints its whole state after the first line.
      else reject(new Error(reason.split("\n")[0] || `TALA stopped (${code})`));
    });
    // A program that stops before it read the whole graph is reported when it closes.
    child.stdin.once("error", () => {});
    child.stdin.end(JSON.stringify(graph));
  });
}

/**
 * Routes that lay graphs out with the layout engines that run outside the browser
 *
 * GET /api/layout responds with the names of the engines that can be used, as `{ engines }`. POST
 * /api/layout/tala with a graph responds with that graph laid out by TALA, see tala/layout.go for
 * both. A layout stops when the client closes the request. A failed layout responds with
 * `{ error }`.
 *
 * @param {Object} options
 * @param {(() => string)|null} options.talaPath Finds the reef-tala program, or null when this Reef
 * has none
 * @returns {express.Router}
 */
export function layoutApi({ talaPath }) {
  const router = express.Router();
  router.get("/api/layout", (request, response) => {
    response.json({ engines: talaPath ? ["tala"] : [] });
  });
  if (!talaPath) return router;

  router.post(
    "/api/layout/tala",
    express.json({ limit: MAX_GRAPH_SIZE }),
    async (request, response) => {
      const closed = new AbortController();
      response.once("close", () => closed.abort());
      try {
        const laidOut = await runTala(talaPath(), request.body, {
          signal: closed.signal,
        });
        response.type("json").send(laidOut);
      } catch (error) {
        if (!response.destroyed)
          response.status(500).json({ error: error.message });
      }
    },
  );
  return router;
}
