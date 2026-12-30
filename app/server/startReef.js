import { existsSync, statSync } from "node:fs";
import express from "express";
import { REEF_VERSION } from "../src/domain/reefVersion.js";
import { cliOptions, USAGE } from "./cliOptions.js";
import { layoutApi } from "./layoutApi.js";
import { listen } from "./listen.js";
import { openBrowser } from "./openBrowser.js";
import { projectApi } from "./projectApi.js";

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
 * Serves the app and the diagrams in the folder from the arguments on localhost, and opens it in
 * the browser. Stops with a message for arguments it can't use, a folder that doesn't exist or a
 * fixed port that is taken.
 *
 * @param {Object} options
 * @param {string[]} options.args Arguments after the command
 * @param {Function} options.serveApp Request handler that serves the built app's files
 * @param {(() => string)|null} options.talaPath Finds the reef-tala program, or null when
 * there is none
 * @returns {Promise<void>}
 */
export async function startReef({ args, serveApp, talaPath }) {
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
  if (!existsSync(options.dir) || !statSync(options.dir).isDirectory())
    fail(`${options.dir} isn't a folder`);

  const app = express();
  app.use(layoutApi({ talaPath }));
  app.use(projectApi({ workingDir: options.dir }));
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
