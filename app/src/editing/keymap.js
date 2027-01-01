// Keys of the graph editor. Each binding works on the selection it names, a node, a node or a
// subgraph (an item), any selection, nothing or a subgraph (surroundings), or with or without one. Keys pressed with Ctrl, Cmd or Alt are left to the browser.
export const KEYMAP = [
  {
    keys: ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"],
    label: "Arrow keys",
    action: "move",
    on: "any",
    description:
      "Select the nearest node in that direction, with Shift the nearest relation",
  },
  {
    keys: ["Enter"],
    label: "Enter",
    action: "rename",
    on: "selection",
    description: "Rename the selected node, relation or subgraph",
  },
  {
    keys: ["n", "N"],
    label: "N",
    action: "addNext",
    on: "node",
    description:
      "Add a node after the selected node, a step, a class, an idea or an element, and rename it. In a mindmap, Shift+N adds the idea next to it",
  },
  {
    keys: ["n", "N"],
    label: "N",
    action: "addAlone",
    on: "surroundings",
    description:
      "In a C4 diagram with nothing or a boundary selected, add an element there and rename it",
  },
  {
    keys: ["r", "R"],
    label: "R",
    action: "connect",
    on: "node",
    description:
      "Start a relation or move the existing one from a flowchart Start. Arrow keys pick the target, Enter confirms, Escape cancels",
  },
  {
    keys: ["1", "2", "3", "4", "5", "6", "7", "8"],
    label: "1 to 8",
    action: "pick",
    on: "selection",
    description:
      "Pick what the inspector offers, in its order. Flowchart node: Process, Decision, Terminator. Subgraph: its direction. Class: no stereotype, then the stereotypes. Idea: its shape. C4 element: Person, System, Container, Component. Relation: its kinds",
  },
  {
    keys: ["c", "C"],
    label: "C, Shift+C",
    action: "cycleClass",
    on: "item",
    description:
      "Give the selected node or subgraph the next or previous style class",
  },
  {
    keys: ["g", "G"],
    label: "G",
    action: "group",
    on: "item",
    description:
      "Put the selected node or subgraph in a new subgraph, composite state or boundary and rename it",
  },
  {
    keys: ["Delete"],
    label: "Delete",
    action: "delete",
    on: "selection",
    description:
      "Delete the selected node or relation. A selected subgraph is ungrouped, its content stays",
  },
  {
    keys: [" "],
    label: "Space",
    action: "fit",
    on: "any",
    description: "Zoom to fit the whole diagram",
  },
  {
    keys: ["Escape"],
    label: "Escape",
    action: "deselect",
    on: "any",
    description:
      "Cancel renaming or drawing a relation, close a menu, or deselect",
  },
  {
    // A pointer gesture, listed with the keys so it can be found. No key starts it.
    keys: [],
    label: "Shift+drag",
    action: "moveNode",
    on: "node",
    description:
      "Move a node into or out of a box (subgraph or namespace), or along its row. Escape cancels",
  },
  {
    keys: ["?"],
    label: "?",
    action: "help",
    on: "any",
    description: "Show or hide these shortcuts",
  },
];

// Whether a binding works for each kind of selection it can be on.
const WORKS_ON = {
  any: () => true,
  selection: (selection) => !!selection,
  node: (selection) => selection === "node",
  item: (selection) => selection === "node" || selection === "subgraph",
  surroundings: (selection) => !selection || selection === "subgraph",
};

/**
 * Action of a key press in the graph editor (if any)
 *
 * @param {{key: string, shiftKey: boolean, ctrlKey: boolean, metaKey: boolean, altKey: boolean}} event Key press
 * @param {"node"|"edge"|"subgraph"|null} selection Kind of the selected item, or null when nothing is selected
 * @returns {{action: string, key: string, shift: boolean}|null}
 */
export function keyAction(event, selection) {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const binding = KEYMAP.find(
    (b) => b.keys.includes(event.key) && WORKS_ON[b.on](selection),
  );
  if (!binding) return null;
  return { action: binding.action, key: event.key, shift: event.shiftKey };
}
