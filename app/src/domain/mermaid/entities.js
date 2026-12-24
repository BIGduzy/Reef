// Characters Mermaid's named entities stand for, such as #quot; for a double quote.
const NAMED = {
  quot: '"',
  amp: "&",
  lt: "<",
  gt: ">",
  apos: "'",
  nbsp: " ",
  colon: ":",
  semi: ";",
  num: "#",
};

/**
 * Text with the entities Mermaid's parser leaves in it turned back into the characters they stand for
 *
 * Mermaid writes `#quot;` and `#58;` in its text as placeholders until it draws, and escapes some
 * characters as HTML entities, such as `&lt;`.
 *
 * @param {string} text Text as Mermaid's parser returns it
 * @returns {string}
 */
export function decodeEntities(text) {
  // One pass, so a character an entity stands for is never read as part of another entity.
  return text.replace(
    /ﬂ°°(\d+)¶ß|ﬂ°(\w+)¶ß|#(\d+);|&(lt|gt|quot|apos|amp|#39);/g,
    (all, placeholderCode, placeholderName, code, htmlName) => {
      if (placeholderCode ?? code)
        return String.fromCharCode(Number(placeholderCode ?? code));
      if (placeholderName)
        return NAMED[placeholderName] ?? `#${placeholderName};`;
      return htmlName === "#39" ? "'" : NAMED[htmlName];
    },
  );
}

/**
 * Text written so Mermaid reads it back as the same characters
 *
 * Double quotes and the characters given are written as numbered entities, which Mermaid turns back
 * into the characters when it draws.
 *
 * @param {string} text Text to write
 * @param {string} [characters] Characters to write as entities besides the double quote (if any)
 * @returns {string}
 */
export function encodeEntities(text, characters = "") {
  const special = new Set(['"', ...characters]);
  return [...text]
    .map((c) => (special.has(c) ? `#${c.charCodeAt(0)};` : c))
    .join("");
}

/**
 * Title of a diagram from its front matter (if any)
 *
 * @param {string} source Mermaid source text
 * @returns {string|null}
 */
export function frontMatterTitle(source) {
  const frontMatter = source.match(/^\s*---\r?\n([\s\S]*?)\r?\n---/)?.[1];
  const title = frontMatter?.match(/^title:\s*(.*?)\s*$/m)?.[1];
  if (!title) return null;
  return title.replace(/^(["'])(.*)\1$/, "$2");
}
