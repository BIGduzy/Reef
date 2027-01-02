import { resolve } from "node:path";
import { parseArgs } from "node:util";

// Port Reef listens on when none is given. When it is taken the next free one is used.
export const DEFAULT_PORT = 4321;

export const USAGE = `Usage: reef [dir] [options]
       reef export <diagram.mmd> [--layout <name>] [--fragment] [--lavish] [-o <file.html>]

Opens the Mermaid diagrams in dir, or in the current folder, in the browser.
Export writes HTML for Lavish to standard output without starting the editor.

Export options
  --layout <name>           Lay the diagram out with dagre (default) or tala, or a mindmap with
                            radial (its default), tidy-tree, dagre or tala
  --lavish                  Include diagram feedback controls and the relative source path
  --fragment                Write just the diagram to put inside an HTML page
  -o, --output <file.html>  Write to a file instead of standard output

Options
  --port <number>  Listen on this port only, instead of ${DEFAULT_PORT} or the next free one
  --bridge <file>  Run a trusted document bridge with Node
  --bridge-node <file>  Node executable for the bridge
  --bridge-config <file>  Bridge configuration data
  --no-open        Don't open the browser
  -v, --version    Show the version of Reef
  -h, --help       Show this help
`;

// Names of the layout engines an export can ask for.
const LAYOUTS = ["dagre", "tala", "radial", "tidy-tree"];

const EDITOR_OPTIONS = {
  bridge: { type: "string" },
  "bridge-config": { type: "string" },
  "bridge-node": { type: "string" },
  port: { type: "string" },
  "no-open": { type: "boolean" },
};

const EXPORT_OPTIONS = {
  lavish: { type: "boolean" },
  layout: { type: "string" },
  fragment: { type: "boolean" },
  output: { type: "string", short: "o" },
};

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
 * @returns {{diagram: string, fragment: boolean, lavish?: boolean, layout?: string, output?: string} |
 *   {dir: string, port: number, isPortFixed: boolean, open: boolean, help: boolean, version: boolean} |
 *   {help?: boolean, version?: boolean}}
 */
export function cliOptions(args, { cwd, env = {} }) {
  const exporting = args[0] === "export";
  const { values, positionals } = parseArgs({
    args: exporting ? args.slice(1) : args,
    allowPositionals: true,
    options: {
      ...(exporting ? EXPORT_OPTIONS : EDITOR_OPTIONS),
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
    },
  });
  if (exporting) {
    if (values.help || values.version) return values;
    if (positionals.length !== 1 || !positionals[0].endsWith(".mmd"))
      throw new Error("Expected one .mmd file to export");
    if (values.output !== undefined && !/\.html?$/i.test(values.output))
      throw new Error("Expected an HTML output file");
    if (values.layout !== undefined && !LAYOUTS.includes(values.layout))
      throw new Error(`Expected --layout to be one of ${LAYOUTS.join(", ")}`);
    return {
      layout: values.layout,
      lavish: values.lavish,
      diagram: resolve(cwd, positionals[0]),
      fragment: !!values.fragment,
      output: values.output && resolve(cwd, values.output),
    };
  }
  if (positionals.length > 1)
    throw new Error(`Expected one folder, got ${positionals.join(" ")}`);
  const typedPort = values.port ?? env.PORT;
  return {
    ...(values.bridge && {
      bridge: resolve(cwd, values.bridge),
      bridgeNode: values["bridge-node"] && resolve(cwd, values["bridge-node"]),
      bridgeConfig:
        values["bridge-config"] && resolve(cwd, values["bridge-config"]),
    }),
    dir: resolve(cwd, positionals[0] ?? "."),
    port: typedPort === undefined ? DEFAULT_PORT : portNumber(typedPort),
    isPortFixed: typedPort !== undefined,
    open: !values["no-open"],
    help: !!values.help,
    version: !!values.version,
  };
}
