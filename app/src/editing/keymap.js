// Keys of the graph editor. Each binding works on the selection it names: a node, a relation, any
// selection, or with or without one. Keys pressed with Ctrl, Cmd or Alt are left to the browser.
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
    description: "Rename the selected node or relation",
  },
  {
    keys: ["n", "N"],
    label: "N",
    action: "addNext",
    on: "node",
    description:
      "Add a node after the selected node, a step, a class or an idea, and rename it. In a mindmap, Shift+N adds the idea next to it",
  },
  {
    keys: ["r", "R"],
    label: "R",
    action: "connect",
    on: "node",
    description:
      "Start a relation from the selected node: arrow keys pick the node, Enter connects, Escape cancels",
  },
  {
    keys: ["1", "2", "3", "4", "5", "6", "7", "8"],
    label: "1 to 8",
    action: "pick",
    on: "selection",
    description:
      "Pick what the inspector offers, in its order. Flowchart node: Process, Decision, Terminator. Class: no stereotype, then the stereotypes. Relation: its kinds",
  },
  {
    keys: ["c", "C"],
    label: "C, Shift+C",
    action: "cycleClass",
    on: "node",
    description: "Give the selected node the next or previous style class",
  },
  {
    keys: ["Delete"],
    label: "Delete",
    action: "delete",
    on: "selection",
    description: "Delete the selected node or relation",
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
    description: "Cancel renaming, or deselect",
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

/**
 * Action of a key press in the graph editor (if any)
 *
 * @param {{key: string, shiftKey: boolean, ctrlKey: boolean, metaKey: boolean, altKey: boolean}} event Key press
 * @param {"node"|"edge"|null} selection Kind of the selected item, or null when nothing is selected
 * @returns {{action: string, key: string, shift: boolean}|null}
 */
export function keyAction(event, selection) {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const binding = KEYMAP.find((b) => b.keys.includes(event.key));
  if (!binding) return null;
  if (binding.on === "selection" && !selection) return null;
  if (binding.on === "node" && selection !== "node") return null;
  return { action: binding.action, key: event.key, shift: event.shiftKey };
}
