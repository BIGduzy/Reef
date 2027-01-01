import icons from "@fortawesome/fontawesome-free/metadata/icon-families.json" with { type: "json" };
import { isFontAwesome } from "../../domain/mindmap";

/**
 * SVG glyph for a mindmap icon so it works without the editor's fonts
 *
 * @param {string} icon Icon classes such as fa fa-book
 * @returns {Object|null} Font Awesome glyph or null to show the icon's name
 */
export function exportIcon(icon) {
  if (!isFontAwesome(icon)) return null;
  const classes = icon.split(/\s+/);
  const style = classes.some((c) => c === "fab" || c === "fa-brands")
    ? "brands"
    : classes.some((c) => c === "far" || c === "fa-regular")
      ? "regular"
      : "solid";
  const name = classes
    .find(
      (c) =>
        c.startsWith("fa-") &&
        !["fa-solid", "fa-brands", "fa-regular"].includes(c),
    )
    ?.slice(3);
  const entry =
    icons[name] ??
    Object.values(icons).find((item) => item.aliases?.names?.includes(name));
  const glyphs = entry?.svgs?.classic;
  return glyphs?.[style] ?? glyphs?.solid ?? glyphs?.brands ?? null;
}
