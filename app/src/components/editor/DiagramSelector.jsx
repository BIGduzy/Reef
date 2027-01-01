import { DIAGRAM_TYPES } from "../../domain/diagramTypes";
import { applySource } from "../../pipeline/applySource";

// Picture of each diagram type Reef can edit, drawn in a 48 by 36 box.
const GLYPHS = {
  Flowchart: (
    <>
      <rect x="14" y="2" width="20" height="8" rx="4" />
      <path d="M24 10v5M24 15l7 5-7 5-7-5z M24 25v5" />
      <rect x="16" y="30" width="16" height="5" rx="1" />
    </>
  ),
  Mindmap: (
    <>
      <ellipse cx="24" cy="18" rx="8" ry="5" />
      <path d="M32 16c4-6 6-8 10-8M32 20c4 6 6 8 10 8M16 16c-4-6-6-8-10-8M16 20c-4 6-6 8-10 8" />
      <path d="M40 8h6M40 28h6M2 8h6M2 28h6" />
    </>
  ),
  Class: (
    <>
      <rect x="4" y="4" width="16" height="22" rx="1" />
      <path d="M4 11h16M4 18h16" />
      <rect x="30" y="10" width="14" height="22" rx="1" />
      <path d="M30 17h14M30 24h14M20 15h10" />
      <path d="M26 12l4 3-4 3" />
    </>
  ),
  C4: (
    <>
      <circle cx="10" cy="6" r="3.5" />
      <rect x="3" y="10" width="14" height="8" rx="3" />
      <rect x="24" y="3" width="21" height="30" rx="2" strokeDasharray="3 2" />
      <rect x="28" y="9" width="13" height="8" rx="1" />
      <path d="M28 24c0-3 13-3 13 0v5c0 3-13 3-13 0zM28 24c0 3 13 3 13 0" />
      <path d="M17 13h11M25 11l3 2-3 2M34.5 17v5" />
    </>
  ),
  "State diagram": (
    <>
      <circle cx="6" cy="18" r="3" fill="currentColor" />
      <path d="M9 18h5M12 16l2 2-2 2" />
      <rect x="14" y="12" width="18" height="12" rx="4" />
      <path d="M32 18h5M35 16l2 2-2 2" />
      <circle cx="41" cy="18" r="4" />
      <circle cx="41" cy="18" r="2" fill="currentColor" />
    </>
  ),
};

/**
 * Choice of diagram type for a diagram that has nothing parsed yet
 *
 * Shows a large picture of each diagram type Reef can edit. Picking one starts the diagram with
 * that type's starter text, in place of any text typed so far.
 *
 * @param {Object} props
 * @param {string} props.tabName Diagram to start
 * @returns {JSX.Element}
 */
export function DiagramSelector({ tabName }) {
  return (
    <section className="diagram-selector" aria-label="Pick a diagram type">
      {DIAGRAM_TYPES.filter((d) => d.isEditable).map(({ type, starter }) => (
        <button
          key={type}
          type="button"
          className="diagram-selector-type"
          title={`Start a ${type.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()).replace(/( diagram)?$/, " diagram")}`}
          onClick={() => applySource(tabName, starter)}
        >
          <svg
            viewBox="0 0 48 36"
            width="144"
            height="108"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {GLYPHS[type]}
          </svg>
          <span className="diagram-selector-name">{type}</span>
        </button>
      ))}
    </section>
  );
}
