import { existsSync, statSync } from "node:fs";
import express from "express";
import { REEF_VERSION } from "../src/domain/reefVersion.js";
import { cliOptions, USAGE } from "./cliOptions.js";
import { exportDiagram } from "./exportDiagram.js";
import { layoutApi } from "./layoutApi.js";
import { listen } from "./listen.js";
import { openBrowser } from "./openBrowser.js";
import { startBridge } from "./bridge.js";
import { localRequest, projectApi } from "./projectApi.js";

// Reef only listens on this computer.
const HOST = "127.0.0.1";

/**
 * Stops Reef with a message
 *
 * @param {string} message What went wrong
 * @returns {never}
 */
function fail(message) {
  console.error(message);
  process.exit(1);
}

/**
 * Runs the reef command
 *
 * Exports one diagram or opens the editor on localhost for the given folder.
 * Stops with a message when the command fails.
 *
 * @param {Object} options
 * @param {string[]} options.args Arguments after the command
 * @param {Function} options.renderDiagram Renders one diagram as HTML
 * @param {Function|null} options.serveApp Request handler for the app, or null until it is built
 * @param {(() => string)|null} options.talaPath Finds the reef-tala program, or null when
 * there is none
 * @returns {Promise<void>}
 */
export async function startReef({ args, serveApp, talaPath, renderDiagram }) {
  let options;
  try {
    options = cliOptions(args, { cwd: process.cwd(), env: process.env });
  } catch (error) {
    fail(`${error.message}\n\n${USAGE}`);
  }
  if (options.help) {
    console.log(USAGE);
    return;
  }
  if (options.version) {
    console.log(REEF_VERSION);
    return;
  }
  if (options.diagram) {
    try {
      await exportDiagram(options, renderDiagram, talaPath);
    } catch (error) {
      fail(`Couldn't export ${options.diagram}. ${error.message}`);
    }
    return;
  }
  if (!serveApp) fail("The app isn't built yet. Run npm run build first.");
  if (!existsSync(options.dir) || !statSync(options.dir).isDirectory())
    fail(`${options.dir} isn't a folder`);

  const app = express();
  const bridge = options.bridge ? await startBridge(options) : null;
  app.use(localRequest);
  app.use(layoutApi({ talaPath }));
  app.use(projectApi({ workingDir: options.dir, bridge }));
  app.use(serveApp);

  try {
    const { port } = await listen(app, {
      host: HOST,
      port: options.port,
      isPortFixed: options.isPortFixed,
    });
    const url = `http://${HOST}:${port}`;
    console.log(`Reef ${REEF_VERSION} is reading ${options.dir}`);
    console.log(`Open ${url}`);
    if (options.open)
      openBrowser(url, () => console.log("Couldn't open the browser."));
  } catch (error) {
    fail(
      error.code === "EADDRINUSE"
        ? `Port ${options.port} is taken. Pick another one with --port.`
        : error.message,
    );
  }
}
