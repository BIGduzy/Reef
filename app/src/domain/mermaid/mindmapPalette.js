// A color of a mindmap's palette as Reef writes it in the front matter's themeCSS. It colors the
// ideas with the color's class, which Mermaid puts on each idea written with it after :::. Mermaid
// 13 dropped themeCSS, so only Reef and earlier versions of Mermaid draw these colors.
const RULE =
  /\.([A-Za-z_][\w-]*) rect, \.\1 path, \.\1 circle, \.\1 polygon \{ fill: (#[0-9a-fA-F]{3,8}) !important; \} \.\1 text \{ fill: (#[0-9a-fA-F]{3,8}) !important; \} \.\1 span \{ color: #[0-9a-fA-F]{3,8} !important; \}\s*/g;

/**
 * CSS that colors the ideas of a mindmap with a color of its palette
 *
 * @param {{name: string, style: {fill: string, color: string}}} color Color of the palette
 * @returns {string}
 */
function colorRule({ name, style }) {
  const n = `.${name}`;
  return (
    `${n} rect, ${n} path, ${n} circle, ${n} polygon { fill: ${style.fill} !important; } ` +
    `${n} text { fill: ${style.color} !important; } ` +
    `${n} span { color: ${style.color} !important; }`
  );
}

/**
 * Palette of a mindmap from the CSS of its front matter, and the rest of that CSS
 *
 * @param {string} [css] The front matter's themeCSS (if any)
 * @returns {{palette: {name: string, style: {fill: string, color: string}}[], otherCss: string}}
 */
export function paletteFromCss(css = "") {
  const palette = [...css.matchAll(RULE)].map(([, name, fill, color]) => ({
    name,
    style: { fill, color },
  }));
  return { palette, otherCss: css.replace(RULE, "").trim() };
}

/**
 * CSS of a mindmap's front matter with its palette written after the rest of it
 *
 * @param {Object[]} palette Colors of the palette, each with its name and style
 * @param {string} otherCss CSS of the front matter that isn't the palette's
 * @returns {string|undefined} The CSS, or nothing when there is none
 */
export function paletteToCss(palette, otherCss) {
  const css = [otherCss, ...palette.map(colorRule)].filter(Boolean).join(" ");
  return css || undefined;
}
