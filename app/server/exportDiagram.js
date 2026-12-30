import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, relative, sep } from "node:path";
import { runTala } from "./layoutApi.js";

/**
 * Text for an HTML element
 *
 * @param {string} text Plain text
 * @returns {string}
 */
function htmlText(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/**
 * Exports one diagram as HTML to a file or standard output
 *
 * Renders before replacing an earlier export so a parse error leaves it intact.
 *
 * @param {Object} options
 * @param {string} options.diagram Path to the diagram file
 * @param {string} [options.layout] Layout engine to use (if any)
 * @param {boolean} [options.lavish] Include diagram feedback controls for Lavish
 * @param {boolean} options.fragment Write just the diagram without a surrounding page
 * @param {string} [options.output] Path to the HTML file (if any)
 * @param {Function} renderDiagram Renders the diagram as an HTML fragment
 * @param {(() => string)|null} talaPath Finds the TALA program, or null when unavailable
 * @returns {Promise<void>}
 */
export async function exportDiagram(
  { diagram, fragment, output, layout, lavish },
  renderDiagram,
  talaPath,
) {
  const source = await readFile(diagram, "utf8");
  // Keep the diagram id stable across edits and distinct for diagrams in the same artifact.
  const name = basename(diagram, ".mmd");
  const slug = name.replace(/[^a-zA-Z0-9_-]+/g, "-");
  const hash = createHash("sha256").update(diagram).digest("hex").slice(0, 16);
  // An artifact can compare layouts of the same source. Keep their selectors and SVG markers distinct.
  const id = fragment && layout ? `${hash}-${layout}` : hash;
  // The artifact may be shared. Keep machine paths and names of parent folders private.
  const path = relative(process.cwd(), diagram);
  const sourcePath =
    isAbsolute(path) || path.startsWith(".." + sep)
      ? basename(diagram)
      : path.split(sep).join("/");
  const body = await renderDiagram(source, `reef-${slug}-${id}`, {
    layout,
    feedbackSource: lavish ? sourcePath : undefined,
    async runProgram(engine, graph) {
      if (engine !== "tala" || !talaPath)
        throw new Error("This build of Reef does not include TALA");
      return JSON.parse(await runTala(talaPath(), graph));
    },
  });
  const html = fragment
    ? body
    : `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${htmlText(name)}</title>
<style>
body > .reef-diagram {
  display: grid;
  align-items: center;
  align-content: center;
  min-height: 100dvh;
  grid-template-columns: minmax(0, 1fr);
}
@supports (transform: scale(calc(1px / 1px))) {
  body > .reef-diagram .reef-frame {
    width: min(100%, 100dvh * var(--ratio), 2 * var(--width));
  }
}
</style>
</head>
<body style="margin:0">
${body}</body>
</html>
`;
  if (!output) {
    process.stdout.write(html);
    return;
  }
  await mkdir(dirname(output), { recursive: true });
  const temporary = `${output}.${process.pid}.tmp`;
  try {
    await writeFile(temporary, html);
    await rename(temporary, output);
  } finally {
    await rm(temporary, { force: true });
  }
}
