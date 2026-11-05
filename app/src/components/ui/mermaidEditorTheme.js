// Base style of the highlighted code. The font is inherited so the highlighted text lines up with
// the transparent textarea on top of it.
const base = {
  color: "var(--ink)",
  background: "transparent",
  fontFamily: "inherit",
  textShadow: "none",
};

// Prism theme for Mermaid source, in the colors of the app's CSS variables.
export const mermaidEditorTheme = {
  'code[class*="language-"]': base,
  'pre[class*="language-"]': base,
  comment: { color: "var(--ink-soft)", fontStyle: "italic" },
  keyword: { color: "var(--accent)", fontWeight: 600 },
  operator: { color: "var(--ink-soft)" },
  punctuation: { color: "var(--ink-soft)" },
  string: { color: "var(--good)" },
  property: { color: "var(--ink)" },
  important: { color: "var(--warn)", fontWeight: 600 },
  entity: { color: "var(--ink)" },
};
