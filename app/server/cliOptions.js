import { resolve } from "node:path";
import { parseArgs } from "node:util";

// Port Reef listens on when none is given. When it is taken the next free one is used.
export const DEFAULT_PORT = 4321;

export const USAGE = `Usage: reef [dir] [options]

Opens the Mermaid diagrams in dir, or in the current folder, in the browser.

Options
  --port <number>  Listen on this port only, instead of ${DEFAULT_PORT} or the next free one
  --no-open        Don't open the browser
  -v, --version    Show the version of Reef
  -h, --help       Show this help
`;

/**
 * Number of a port as typed, or an error for anything that isn't a port
 *
 * @param {string} typed Port as typed
 * @returns {number}
 */
function portNumber(typed) {
  const port = Number(typed);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error(`${typed} isn't a port number`);
  return port;
}

/**
 * Options of the reef command from its arguments
 *
 * The folder is the first argument, or the current folder. A port given with --port or the PORT
 * environment variable is the only port tried. Without one, Reef tries the default port and the
 * ports after it. Throws for an unknown option or a port that isn't a number.
 *
 * @param {string[]} args Arguments after the command
 * @param {Object} context
 * @param {string} context.cwd Folder the command runs in
 * @param {Object} [context.env] Environment variables
 * @returns {{dir: string, port: number, isPortFixed: boolean, open: boolean, help: boolean, version: boolean}}
 */
export function cliOptions(args, { cwd, env = {} }) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      port: { type: "string" },
      "no-open": { type: "boolean" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
    },
  });
  if (positionals.length > 1)
    throw new Error(`Expected one folder, got ${positionals.join(" ")}`);
  const typedPort = values.port ?? env.PORT;
  return {
    dir: resolve(cwd, positionals[0] ?? "."),
    port: typedPort === undefined ? DEFAULT_PORT : portNumber(typedPort),
    isPortFixed: typedPort !== undefined,
    open: !values["no-open"],
    help: !!values.help,
    version: !!values.version,
  };
}
