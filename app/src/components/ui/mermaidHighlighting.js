import { HighlightStyle, StreamLanguage } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { C4_KINDS, C4_STATEMENTS } from "../../domain/c4";

// Words that start a Mermaid statement or name a diagram type.
const KEYWORDS = new Set([
  "flowchart",
  "graph",
  "subgraph",
  "end",
  "direction",
  "classDef",
  "class",
  "style",
  "linkStyle",
  "click",
  "sequenceDiagram",
  "participant",
  "actor",
  "box",
  "loop",
  "alt",
  "else",
  "opt",
  "par",
  "and",
  "rect",
  "note",
  "Note",
  "autonumber",
  "classDiagram",
  "stateDiagram-v2",
  "stateDiagram",
  "erDiagram",
  "gantt",
  "pie",
  "mindmap",
  "gitGraph",
  "title",
  ...C4_KINDS.map(({ kind }) => kind),
  ...C4_STATEMENTS,
]);

// Directions a flowchart can flow in.
const DIRECTIONS = new Set(["TD", "TB", "BT", "LR", "RL"]);

// Opening brackets of a label and the bracket that closes it.
const LABEL_CLOSERS = { "[": "]", "(": ")", "{": "}", "|": "|", '"': '"' };

/**
 * Reads the next token of a line of Mermaid source
 *
 * @param {Object} stream Stream over the line
 * @returns {string|null} Token type, or null for plain text
 */
function readToken(stream) {
  if (stream.eatSpace()) return null;
  if (stream.match("%%")) {
    stream.skipToEnd();
    return "comment";
  }
  if (stream.match(/^---\s*$/)) return "meta";
  if (stream.match(/^[-=.<>ox*|]{2,}[>x)o]?/)) return "operator";
  const opener = stream.peek();
  if (opener in LABEL_CLOSERS) {
    stream.next();
    // Doubled brackets, such as [[ or ((, open one label.
    while (stream.peek() === opener) stream.next();
    if (!stream.skipTo(LABEL_CLOSERS[opener])) stream.skipToEnd();
    while (stream.peek() === LABEL_CLOSERS[opener]) stream.next();
    return "string";
  }
  if (stream.match(/^[\w-]+/)) {
    const word = stream.current();
    if (KEYWORDS.has(word) || DIRECTIONS.has(word)) return "keyword";
    return "variableName";
  }
  stream.next();
  return "punctuation";
}

// Mermaid source as a language the editor can highlight.
export const mermaidLanguage = StreamLanguage.define({
  name: "mermaid",
  token: readToken,
});

// Colors of the highlighted source, from the app's CSS variables.
export const mermaidHighlightStyle = HighlightStyle.define([
  { tag: tags.comment, color: "var(--ink-soft)", fontStyle: "italic" },
  { tag: tags.keyword, color: "var(--accent)", fontWeight: "600" },
  { tag: tags.operator, color: "var(--ink-soft)" },
  { tag: tags.punctuation, color: "var(--ink-soft)" },
  { tag: tags.string, color: "var(--good)" },
  { tag: tags.meta, color: "var(--ink-soft)" },
  { tag: tags.variableName, color: "var(--ink)" },
]);
