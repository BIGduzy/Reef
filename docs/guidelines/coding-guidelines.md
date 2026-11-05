# Coding guidelines

How to write good code for Reef.

## Formatting

Code is formatted with [Prettier](https://prettier.io) using its default settings. Format on save in
your editor, or run `npx prettier --write <file>` in `app/`. The test suite checks that every source
file is formatted.

## Architecture

Code follows the [architecture guidelines](../architecture/GUIDELINES.md). They decide which layer
code belongs in, what it may depend on and how pipelines, commands and gestures are built.

## Documenting code

Good documentation explains what the code is and does, and keeps being true until its API or
behaviour changes. A refactor shouldn't make it wrong.

- Write plain, short sentences. Join them with commas or "and", never with colons, semicolons or
  dashes.
- Be explicit. Write "diagram types", not "types".
- Use "(if any)" for something that is optional.
- Leave out implementation details, unless the reader needs them to use the code correctly.
- Don't describe where or when the code is used. Callers change, the code doesn't.
- Don't explain why something is named the way it is.
- Explain a choice only when the code would look wrong without it.
- Product and design decisions belong in the spec, not in the code.

### Functions and components

Document every exported function and component with JSDoc. Start with a short summary without a
period, then a blank line and a sentence or two about what it does (if needed). Document each
parameter and the return value. Props are documented as `props.name`.

```jsx
/**
 * Strategy that shows read-only badge, errors (if any) and the MermaidView
 *
 * Uses MermaidView to parse and render diagrams
 *
 * @param {Object} props
 * @param {Object} props.diagram Diagram to show
 * @returns {JSX.Element}
 */
export function FallbackStrategy({ diagram }) {
```

Callbacks are documented with their signature and when they are called.

```jsx
/**
 * Inspector for an edge in a flowchart
 *
 * Shows the relations to pick from, with the current one highlighted, and a button to delete the
 * edge.
 *
 * @param {Object} props
 * @param {string} props.edgeId Edge to inspect
 * @param {number} props.x Horizontal position to show the inspector at, in diagram coordinates
 * @param {number} props.y Vertical position to show the inspector at, in diagram coordinates
 * @param {string} props.relation Current relation of the edge
 * @param {boolean} props.isVisible Whether the inspector is shown
 * @param {(relation: string) => void} props.onSetRelation Called with the relation the user picks
 * @param {() => void} props.onDelete Called when the user deletes the edge
 * @returns {JSX.Element}
 */
```

An optional parameter is written in brackets. Document the fields of an object parameter when they
are part of the API.

```jsx
 * @param {Object} [props.editing] Editor features (if any), the diagram is read-only without them
 * @param {(command: Object) => void} props.editing.apply Applies an edit command to the diagram
```

### Comments in code

A comment explains what a piece of code is for, or why it is the way it is when that isn't obvious.
Comments are full sentences and end with a period.

```jsx
// A diagram type with no registered strategy isn't supported and resolves to the read-only
// fallback, so every diagram still opens.
const Strategy = editorRegistry[diagram.type] ?? FallbackStrategy;
```

```jsx
const INSPECTOR_STYLE = {
  // Keeps the inspector above the edge label it can overlap.
  zIndex: 20,
};
```

### What to avoid

These comments were all written for Reef and replaced.

Where the code is used, which goes stale as soon as the caller changes.

```jsx
// isVisible is driven by GraphView's own click-tracked open id — see
// NodeInspector for why this isn't React Flow's built-in edge.selected.
```

How other code works, instead of what this code does.

```jsx
// A small preview of the actual line style (RELATIONS' own marker/dashed/
// thick flags, the same ones RelationEdges draws the real edge with).
```

Why something is named the way it is.

```jsx
// Relations a user can pick for a flowchart edge, named by what they mean in the flow.
```

A design decision, which belongs in the spec.

```jsx
// A thick line is a heavier Flow, not a relation of its own (ISO 5807).
```

A colon and a vague word.

```jsx
// Editor features for this diagram type: applying edits and inspecting nodes and edges. Types
// without inspectors get none and are shown read-only.
```
