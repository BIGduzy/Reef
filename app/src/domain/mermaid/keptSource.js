// Start of the header line of each diagram type that is written back, such as "flowchart LR".
export const HEADERS = {
  Flowchart: /^\s*(flowchart|graph)\b/,
  Class: /^\s*classDiagram(-v2)?\b/,
  Mindmap: /^\s*mindmap\b/,
  "State diagram": /^\s*stateDiagram(-v2)?\b/,
  C4: /^\s*C4(Context|Container|Component|Dynamic|Deployment)\b/,
};

// Words that start a statement which doesn't declare a node itself.
const STATEMENT_WORDS = new Set(["direction", "linkStyle"]);

/**
 * Whether a line is a Mermaid comment or directive
 *
 * @param {string} line Line of source text
 * @returns {boolean}
 */
function isComment(line) {
  return line.trim().startsWith("%%");
}

/**
 * Statement line without its labels, quoted text and class suffixes
 *
 * @param {string} statement Statement without leading spaces
 * @returns {string}
 */
function withoutLabels(statement) {
  return (
    statement
      .replace(/\|[^|]*\|/g, " ")
      .replace(/"[^"]*"/g, " ")
      // An asymmetric label starts with > right after its id, unlike the > of an arrow.
      .replace(/(?<=\w)>[^\]]*\]/g, " ")
      .replace(/[[({][^\]})]*[\]})]+/g, " ")
      .replace(/:::[\w-]+/g, " ")
  );
}

/**
 * Ids in a statement line, in the order they're written
 *
 * @param {string} bare Statement without its labels
 * @returns {string[]}
 */
function idsOf(bare) {
  return bare.match(/[\w-]*\w/g) ?? [];
}

/**
 * Name of the class a class, style or click statement starts with, in backticks or up to its
 * braces, generic type, label or class
 *
 * @param {string} rest Statement after its keyword
 * @returns {string}
 */
function classNameIn(rest) {
  const trimmed = rest.trim();
  const quoted = trimmed.match(/^`([^`]+)`/);
  if (quoted) return quoted[1];
  return trimmed.split(/[\s{~[,]|:::/)[0];
}

/**
 * Name of the state a state statement declares, after its quoted label (if any)
 *
 * @param {string} rest Statement after its keyword
 * @returns {string}
 */
function stateNameIn(rest) {
  const named = rest.match(/"[^"]*"\s+as\s+([^\s{]+)/);
  if (named) return named[1];
  return rest.trim().split(/[\s{<]/)[0];
}

/**
 * What a statement line declares, so a comment above it can be written back above the same thing
 *
 * A relation is known by its ends, a node, subgraph or class by its id or name. A class or style
 * statement counts as its first node.
 *
 * @param {string} line Line of source text
 * @returns {string|null} Key such as `node:A`, `edge:A->B`, `subgraph:S` or `classDef:c`, or null
 * for a statement that declares nothing, such as `end`
 */
export function statementKey(line) {
  // The start or end of a state diagram, [*], is written like a label.
  const statement = line.trim().replace(/\[\*\]/g, "[*]_");
  const [word, second = ""] = statement.split(/\s+/);
  if (word === "classDef") return `classDef:${second}`;
  if (word === "state") return `node:${stateNameIn(statement.slice(5))}`;
  if (word === "namespace") return `subgraph:${second}`;
  if (word === "note") return `note:${withoutLabels(statement).trim()}`;
  if (word === "subgraph")
    return `subgraph:${idsOf(withoutLabels(statement.slice(8)))[0]}`;
  if (word === "class") return `node:${classNameIn(statement.slice(5))}`;
  if (["style", "link", "callback", "click"].includes(word))
    return `${word === "style" ? "node" : word}:${classNameIn(statement.slice(word.length))}`;
  if (word === "end" || STATEMENT_WORDS.has(word)) return null;
  const bare = withoutLabels(statement);
  const ids = idsOf(bare);
  if (ids.length === 0) return null;
  const isRelation = /[-=.]{2,}|<-|-[ox>]/.test(bare.replace(/[\w-]*\w/g, " "));
  if (isRelation && ids.length >= 2) return `edge:${ids[0]}->${ids[1]}`;
  return `node:${ids[0]}`;
}

/**
 * Parts of a diagram's source text that its graph model doesn't hold
 *
 * The front matter and everything else before the header line are kept as they are, and so is the
 * header itself. Each comment is kept with the statement below it that declares something, and
 * comments after the last such statement are kept at the end. Text without a header line keeps
 * nothing.
 *
 * @param {string} source Source text of a diagram
 * @param {RegExp} [header] Start of the diagram's header line, a flowchart's by default
 * @param {(line: string) => string|null} [keyOf] Key of what a line declares, as statementKey gives
 * it by default
 * @returns {{before: string[], header: string|null, comments: {lines: string[], key: string}[], after: string[]}}
 */
export function keptSource(
  source,
  header = HEADERS.Flowchart,
  keyOf = statementKey,
) {
  const lines = source.split("\n");
  if (lines.at(-1) === "") lines.pop();
  const kept = { before: [], header: null, comments: [], after: [] };
  // The header comes after the front matter, whose lines can start with the same word, such as a
  // mindmap's configuration.
  const frontMatterEnd =
    lines[0]?.trim() === "---"
      ? lines.findIndex((line, i) => i > 0 && line.trim() === "---")
      : -1;
  const headerAt = lines.findIndex(
    (line, i) => i > frontMatterEnd && header.test(line),
  );
  if (headerAt === -1) return kept;
  kept.before = lines.slice(0, headerAt);
  kept.header = lines[headerAt].trim();

  // Comments wait for the next statement that declares something.
  let pending = [];
  for (const line of lines.slice(headerAt + 1)) {
    if (isComment(line)) {
      pending.push(line);
      continue;
    }
    if (line.trim() === "" || pending.length === 0) continue;
    const key = keyOf(line);
    if (key === null) continue;
    kept.comments.push({ lines: pending, key });
    pending = [];
  }
  kept.after = pending;
  return kept;
}

/**
 * Lines above a diagram's header with their front matter replaced, or with front matter added at
 * the start when they have none
 *
 * @param {string[]} before Lines above the header
 * @param {string[]} frontMatter Lines of the front matter, without the lines of dashes around it
 * @returns {string[]}
 */
function withFrontMatter(before, frontMatter) {
  const end =
    before[0]?.trim() === "---"
      ? before.findIndex((line, i) => i > 0 && line.trim() === "---")
      : -1;
  const rest = end === -1 ? before : before.slice(end + 1);
  return ["---", ...frontMatter, "---", ...rest];
}

/**
 * Source text from sections of written lines, with what the previous text had that the graph
 * model doesn't hold
 *
 * The front matter and anything else above the header are kept, and so is the header itself. A
 * comment is written above the line that declares what it was above, and a comment whose line is
 * gone, or that came after the last statement, at the end. Sections are split by a blank line.
 *
 * @param {{text: string, key: string|null}[][]} sections Lines to write, each with the key of what
 * it declares, as keyOf gives it
 * @param {Object} options
 * @param {string} [options.previousSource] Text the diagram had before (if any)
 * @param {RegExp} options.header Start of the diagram's header line
 * @param {string} options.defaultHeader Header to write when the previous text has none
 * @param {string[]} [options.frontMatter] Lines of the front matter to write in place of the
 * previous text's front matter (if any), without the lines of dashes around it
 * @param {(line: string) => string|null} [options.keyOf] Key of what a line declares, as
 * statementKey gives it by default
 * @param {(header: string) => string} [options.rewriteHeader] Header to write for the one the
 * previous text has, that same one by default
 * @returns {string}
 */
export function writeWithKept(
  sections,
  {
    previousSource = "",
    header,
    defaultHeader,
    frontMatter,
    keyOf = statementKey,
    rewriteHeader = (written) => written,
  },
) {
  const kept = keptSource(previousSource, header, keyOf);
  if (frontMatter) kept.before = withFrontMatter(kept.before, frontMatter);
  const commentsByKey = new Map();
  for (const { lines, key } of kept.comments) {
    commentsByKey.set(key, [...(commentsByKey.get(key) ?? []), ...lines]);
  }
  const withComments = ({ text, key }) => {
    const comments = commentsByKey.get(key) ?? [];
    commentsByKey.delete(key);
    return [...comments, text];
  };

  const body = sections
    .filter((lines) => lines.length > 0)
    .map((lines) => lines.flatMap(withComments).join("\n") + "\n")
    .join("\n");
  const end = [...[...commentsByKey.values()].flat(), ...kept.after];
  return [
    ...kept.before,
    kept.header === null ? defaultHeader : rewriteHeader(kept.header),
    body + end.map((line) => `${line}\n`).join(""),
  ].join("\n");
}
