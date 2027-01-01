// Diagram types a diagram can be, in the order they are offered. Each has the text a new diagram of
// that type starts with, if it can be picked yet, and whether Reef can edit it.
export const DIAGRAM_TYPES = [
  {
    type: "Flowchart",
    starter: "flowchart TD\n    Start([Start])\n",
    isEditable: true,
  },
  {
    type: "Class",
    starter: "classDiagram\n    class NewClass\n",
    isEditable: true,
  },
  {
    type: "Mindmap",
    starter: "mindmap\n  root((Central idea))\n",
    isEditable: true,
  },
  {
    type: "Sequence",
    starter: "sequenceDiagram\n    Alice->>Bob: Hello\n",
    isEditable: false,
  },
  {
    type: "State diagram",
    starter: "stateDiagram-v2\n    [*] --> Idle\n    Idle --> [*]\n",
    isEditable: true,
  },
  {
    type: "C4",
    starter:
      'C4Context\n    Person(user, "User")\n    System(system, "System")\n    Rel(user, system, "Uses")\n',
    isEditable: true,
  },
  {
    type: "Swimlane",
    starter: null,
    isEditable: false,
  },
];

/**
 * Text a new diagram of a diagram type starts with (if it can be picked)
 *
 * @param {string} type Diagram type
 * @returns {string|null}
 */
export function starterSource(type) {
  return DIAGRAM_TYPES.find((d) => d.type === type)?.starter ?? null;
}

/**
 * Whether a diagram's text is still the text a new diagram starts with, or no text at all
 *
 * @param {string} text Text of the diagram
 * @returns {boolean}
 */
export function isUntouchedSource(text) {
  return !text.trim() || DIAGRAM_TYPES.some((d) => d.starter === text);
}
