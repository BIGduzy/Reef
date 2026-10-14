// A minimal Prism token theme built from the app's own CSS variables, so it
// tracks light/dark mode automatically and always shares the exact font as
// the invisible textarea stacked on top of it (mismatched fonts there would
// throw off the two layers' character alignment, making selection look off).
const base = {
  color: 'var(--ink)',
  background: 'transparent',
  fontFamily: 'inherit',
  textShadow: 'none',
}

export const mermaidEditorTheme = {
  'code[class*="language-"]': base,
  'pre[class*="language-"]': base,
  comment: { color: 'var(--ink-soft)', fontStyle: 'italic' },
  keyword: { color: 'var(--accent)', fontWeight: 600 },
  operator: { color: 'var(--ink-soft)' },
  punctuation: { color: 'var(--ink-soft)' },
  string: { color: 'var(--good)' },
  property: { color: 'var(--ink)' },
  important: { color: 'var(--warn)', fontWeight: 600 },
  entity: { color: 'var(--ink)' },
}
