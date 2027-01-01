const characters = new Intl.Segmenter();

/**
 * Text with its lines wrapped at a number of characters
 *
 * Keep the author's line breaks. Break at a space when possible, and split a long
 * identifier only between whole characters.
 *
 * @param {string} text Text to wrap
 * @param {number} limit Most characters on a line
 * @returns {string}
 */
export function wrapped(text, limit) {
  if (text.length <= limit) return text;
  const lines = [];
  for (const line of text.split("\n")) {
    if (line.length <= limit) {
      lines.push(line);
      continue;
    }
    let current = "";
    for (const { segment } of characters.segment(line)) {
      if (current && current.length + segment.length > limit) {
        const space =
          segment === " " ? current.length : current.lastIndexOf(" ");
        lines.push(space > 0 ? current.slice(0, space) : current);
        current = space > 0 ? current.slice(space + 1) : "";
        if (segment === " ") continue;
      }
      current += segment;
    }
    lines.push(current);
  }
  return lines.join("\n");
}
