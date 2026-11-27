// Start of a flowchart's header line, such as "flowchart LR" or "graph TD".
const HEADER = /^\s*(flowchart|graph)\b/;

// Words that start a statement which doesn't declare a node itself.
const STATEMENT_WORDS = new Set(["direction", "click", "linkStyle"]);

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
  if (word === "subgraph")
    return `subgraph:${idsOf(withoutLabels(statement.slice(8)))[0]}`;
  if (word === "class") return `node:${second.split(",")[0]}`;
  if (word === "style") return `node:${second}`;
  if (word === "end" || STATEMENT_WORDS.has(word)) return null;
  const bare = withoutLabels(statement);
  const ids = idsOf(bare);
  if (ids.length === 0) return null;
  const isRelation = /[-=.]{2,}|<-|-[ox>]/.test(bare.replace(/[\w-]*\w/g, " "));
  if (isRelation && ids.length >= 2) return `edge:${ids[0]}->${ids[1]}`;
  return `node:${ids[0]}`;
}

/**
 * Parts of a flowchart's source text that its graph model doesn't hold
 *
 * The front matter and everything else before the header line are kept as they are, and so is the
 * header itself. Each comment is kept with the statement below it that declares something, and
 * comments after the last such statement are kept at the end. Text without a header line keeps
 * nothing.
 *
 * @param {string} source Source text of a flowchart
 * @returns {{before: string[], header: string|null, comments: {lines: string[], key: string}[], after: string[]}}
 */
export function keptSource(source) {
  const lines = source.split("\n");
  if (lines.at(-1) === "") lines.pop();
  const kept = { before: [], header: null, comments: [], after: [] };
  const headerAt = lines.findIndex((line) => HEADER.test(line));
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
