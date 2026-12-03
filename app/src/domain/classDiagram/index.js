// Node type of a class, and of a note, in a class diagram.
export const CLASS_NODE_TYPE = "Class";
export const NOTE_NODE_TYPE = "Note";

// Node type of an interface drawn as a lollipop, which only exists through its relation to the class
// that provides it.
export const INTERFACE_NODE_TYPE = "Interface";

/**
 * Whether a node belongs to one class, a note or a lollipop interface, so it takes no relations of
 * its own and doesn't move on its own
 *
 * @param {Object} [node] Node of a graph model (if any)
 * @returns {boolean}
 */
export function isTiedToClass(node) {
  return node?.type === NOTE_NODE_TYPE || node?.type === INTERFACE_NODE_TYPE;
}

// Relation that ties a note to the class it is for. It isn't a UML relation, so it isn't offered.
export const NOTE_LINK = "noteLink";

// UML relations the relation inspector offers, with their names.
export const CLASS_RELATIONS = [
  { key: "association", name: "Association" },
  { key: "inheritance", name: "Inheritance" },
  { key: "realization", name: "Realization" },
  { key: "composition", name: "Composition" },
  { key: "aggregation", name: "Aggregation" },
  { key: "dependency", name: "Dependency" },
  { key: "link", name: "Link" },
  { key: "dashedLink", name: "Dashed link" },
];

// Stereotypes the class inspector offers. A class can have others, written in the text.
export const STEREOTYPES = ["interface", "abstract", "enumeration", "service"];

// A class name that can be written as a plain Mermaid id.
const PLAIN_NAME = /^[A-Za-z_][\w-]*$/;

/**
 * Whether a class name can be written as a plain Mermaid id
 *
 * @param {string} name Name to check
 * @returns {boolean}
 */
export function isPlainClassName(name) {
  return PLAIN_NAME.test(name);
}

/**
 * Name and generic type of a class name as typed, such as Animal<T> or Animal~T~
 *
 * @param {string} typed Name as typed
 * @returns {{name: string, generic: string|null}}
 */
export function splitGeneric(typed) {
  const match = typed.trim().match(/^(.*?)\s*[<~]([^<>~]*)[>~]\s*$/);
  if (!match) return { name: typed.trim(), generic: null };
  return { name: match[1].trim(), generic: match[2].trim() || null };
}

/**
 * Whether a member line is static ($) or abstract (*), and the line without that marker
 *
 * Mermaid writes the marker right after an attribute's name, or right after a method's
 * parentheses.
 *
 * @param {string} member Member as written, such as +eat(food)$ bool or -int count$
 * @returns {{text: string, isStatic: boolean, isAbstract: boolean}}
 */
export function memberParts(member) {
  const match =
    member.match(/^(.*?\))([$*])(.*)$/) ?? member.match(/^(.*?)([$*])$/);
  if (!match) return { text: member, isStatic: false, isAbstract: false };
  return {
    text: `${match[1]}${match[3] ?? ""}`,
    isStatic: match[2] === "$",
    isAbstract: match[2] === "*",
  };
}

/**
 * First class name of the form NewClass, NewClass2 and so on that no node has
 *
 * @param {Object[]} nodes Nodes of the graph
 * @returns {string}
 */
export function nextClassId(nodes) {
  const taken = new Set(nodes.map((n) => n.id));
  if (!taken.has("NewClass")) return "NewClass";
  let n = 2;
  while (taken.has(`NewClass${n}`)) n++;
  return `NewClass${n}`;
}

/**
 * First note id of the form note0, note1 and so on that no node has
 *
 * @param {Object[]} nodes Nodes of the graph
 * @returns {string}
 */
export function nextNoteId(nodes) {
  const taken = new Set(nodes.map((n) => n.id));
  let n = 0;
  while (taken.has(`note${n}`)) n++;
  return `note${n}`;
}

/**
 * Member as typed, with a generic type typed in angle brackets written in tildes
 *
 * Mermaid writes a generic type as List~int~, so List<int> is written that way.
 *
 * @param {string} typed Member as typed
 * @returns {string}
 */
export function writtenMember(typed) {
  return typed.replace(/[<>]/g, "~");
}

/**
 * Member as Mermaid shows it, with generic types in angle brackets and a colon before the return
 * type of a method
 *
 * A tilde opens a generic type when a name follows it, and closes the one that is open when
 * anything else follows it.
 *
 * @param {string} member Member as written, without its static or abstract marker
 * @param {boolean} isMethod Whether the member is a method
 * @returns {string}
 */
export function shownMember(member, isMethod) {
  let open = 0;
  const shown = [...member]
    .map((c, i) => {
      if (c !== "~") return c;
      const next = member[i + 1] ?? "";
      if (open > 0 && !/[\w]/.test(next)) {
        open--;
        return ">";
      }
      open++;
      return "<";
    })
    .join("");
  if (!isMethod) return shown;
  return shown.replace(/^(.*\))\s+(\S.*)$/, "$1 : $2");
}
