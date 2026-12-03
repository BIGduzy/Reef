// Start of the header line of each diagram type that is written back, such as "flowchart LR".
export const HEADERS = {
  Flowchart: /^\s*(flowchart|graph)\b/,
  Class: /^\s*classDiagram(-v2)?\b/,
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
  const statement = line.trim();
  const [word, second = ""] = statement.split(/\s+/);
  if (word === "classDef") return `classDef:${second}`;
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
 * @returns {{before: string[], header: string|null, comments: {lines: string[], key: string}[], after: string[]}}
 */
export function keptSource(source, header = HEADERS.Flowchart) {
  const lines = source.split("\n");
  if (lines.at(-1) === "") lines.pop();
  const kept = { before: [], header: null, comments: [], after: [] };
  const headerAt = lines.findIndex((line) => header.test(line));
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
    const key = statementKey(line);
    if (key === null) continue;
    kept.comments.push({ lines: pending, key });
    pending = [];
  }
  kept.after = pending;
  return kept;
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
 * it declares, as statementKey gives it
 * @param {Object} options
 * @param {string} [options.previousSource] Text the diagram had before (if any)
 * @param {RegExp} options.header Start of the diagram's header line
 * @param {string} options.defaultHeader Header to write when the previous text has none
 * @returns {string}
 */
export function writeWithKept(
  sections,
  { previousSource = "", header, defaultHeader },
) {
  const kept = keptSource(previousSource, header);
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
    kept.header ?? defaultHeader,
    body + end.map((line) => `${line}\n`).join(""),
  ].join("\n");
}
