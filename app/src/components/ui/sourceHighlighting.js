import { HighlightStyle, StreamLanguage } from "@codemirror/language";
import { tags } from "@lezer/highlight";

// Colors of the highlighted source, from the app's CSS variables.
export const sourceHighlightStyle = HighlightStyle.define([
  { tag: tags.comment, color: "var(--ink-soft)", fontStyle: "italic" },
  { tag: tags.keyword, color: "var(--accent)", fontWeight: "600" },
  { tag: tags.operator, color: "var(--ink-soft)" },
  { tag: tags.punctuation, color: "var(--ink-soft)" },
  { tag: tags.string, color: "var(--good)" },
  { tag: tags.meta, color: "var(--ink-soft)" },
  { tag: tags.variableName, color: "var(--ink)" },
]);

/**
 * Simple quoted strings, keywords and comments supplied as language data.
 * @param {Object} syntax Language vocabulary from the document
 * @returns {StreamLanguage} CodeMirror language
 */
export function documentLanguage(syntax) {
  const keywords = new Set(syntax.keywords);
  return StreamLanguage.define({
    token(stream) {
      if (stream.eatSpace()) return null;
      if (syntax.lineComment && stream.match(syntax.lineComment)) {
        stream.skipToEnd();
        return "comment";
      }
      if (stream.match(/^https?:\/\/[^\s]+/)) return "string";
      if (stream.match(/^"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/)) return "string";
      if (stream.match(/^[\w-]+/))
        return keywords.has(stream.current()) ? "keyword" : "variableName";
      stream.next();
      return "punctuation";
    },
  });
}
