/**
 * A value as YAML writes it, in single quotes when it would otherwise read as something else
 *
 * @param {string|number|boolean} value Value to write
 * @returns {string}
 */
function scalar(value) {
  if (typeof value !== "string") return String(value);
  if (/^[\w.-]+$/.test(value) && !/^(true|false|null|\d.*)$/i.test(value))
    return value;
  return `'${value.replace(/'/g, "''")}'`;
}

/**
 * Lines of YAML for an object, each nested object indented two spaces deeper
 *
 * @param {Object} object Object to write, with objects, strings, numbers and booleans in it
 * @param {string} indent Indentation of the object's keys
 * @returns {string[]}
 */
function yamlLines(object, indent = "") {
  return Object.entries(object)
    .filter(([, value]) => value !== undefined && value !== null)
    .flatMap(([key, value]) =>
      typeof value === "object"
        ? [`${indent}${key}:`, ...yamlLines(value, `${indent}  `)]
        : [`${indent}${key}: ${scalar(value)}`],
    );
}

/**
 * Lines of a diagram's front matter, without the lines of dashes around it
 *
 * @param {Object} frontMatter Front matter to write, such as its title and configuration
 * @returns {string[]}
 */
export function frontMatterLines(frontMatter) {
  return yamlLines(withoutEmpty(frontMatter) ?? {});
}

/**
 * Object without its empty values, nested objects that end up empty included
 *
 * @param {Object} object Object to prune
 * @returns {Object|undefined} The object, or nothing when nothing is left
 */
function withoutEmpty(object) {
  const kept = Object.entries(object).flatMap(([key, value]) => {
    if (value === undefined || value === null) return [];
    if (typeof value !== "object") return [[key, value]];
    const pruned = withoutEmpty(value);
    return pruned ? [[key, pruned]] : [];
  });
  return kept.length > 0 ? Object.fromEntries(kept) : undefined;
}

/**
 * A value as YAML wrote it, without its quotes, and true, false and numbers as themselves
 *
 * @param {string} text Value as written
 * @returns {string|number|boolean}
 */
function readScalar(text) {
  const trimmed = text.trim();
  // A quoted value ends at its closing quote, and a # inside it isn't a comment.
  const single = trimmed.match(/^'((?:[^']|'')*)'/);
  if (single) return single[1].replace(/''/g, "'");
  const double = trimmed.match(/^"([^"]*)"/);
  if (double) return double[1];
  const value = trimmed.replace(/\s+#.*$/, "");
  if (value === "true" || value === "false") return value === "true";
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  return value;
}

/**
 * Front matter of a diagram as an object, for the YAML Reef writes and the like: keys with values
 * or with nested keys, indented by spaces
 *
 * @param {string} source Mermaid source text
 * @returns {Object|null} The front matter, an empty object without one, or null when it has YAML
 * this doesn't read, such as lists or text over several lines
 */
export function readFrontMatter(source) {
  const block = source.match(/^\s*---\r?\n([\s\S]*?)\r?\n---/)?.[1];
  if (block === undefined) return {};
  const root = {};
  const stack = [{ indent: -1, object: root }];
  for (const line of block.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const match = line.match(/^(\s*)([^:#\s][^:#]*?)\s*:(?:\s+(.*))?$/);
    if (!match) return null;
    const [, spaces, key, value = ""] = match;
    if (/^[|>[{&*!-]/.test(value.trim())) return null;
    while (stack.at(-1).indent >= spaces.length) stack.pop();
    const parent = stack.at(-1).object;
    if (value.trim() === "") {
      parent[key] = {};
      stack.push({ indent: spaces.length, object: parent[key] });
    } else {
      parent[key] = readScalar(value);
    }
  }
  return root;
}
