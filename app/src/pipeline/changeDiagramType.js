import { STARTER_SOURCES, useDiagramStore } from "../stores/diagramStore";
import { applySource } from "./applySource";

/**
 * Changes the diagram type of a diagram
 *
 * A diagram whose text is still the text a new diagram starts with becomes a new diagram of the
 * picked type, when that type has one. Any other diagram keeps its text and is laid out as the
 * picked type.
 *
 * @param {string} tab Diagram to change
 * @param {string} type Diagram type to change to
 * @param {Object} [options]
 * @param {(source: string) => Promise<Object>} [options.parse] Parses source text, Mermaid's parser by default
 * @returns {Promise<void>}
 */
export async function changeDiagramType(tab, type, { parse } = {}) {
  const diagram = useDiagramStore.getState().diagrams[tab];
  if (!diagram) return;
  const isUntouched = Object.values(STARTER_SOURCES).includes(diagram.text);
  const starter = STARTER_SOURCES[type];
  if (isUntouched && starter) {
    await applySource(tab, starter, { parse });
    return;
  }
  await applySource(tab, diagram.text, { parse, type });
}
