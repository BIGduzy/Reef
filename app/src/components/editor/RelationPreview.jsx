import { RELATIONS } from "../renderer/relationStyles";

// Shape of each marker at the end of a preview line, which ends at x 30.
const MARKER_SHAPES = {
  arrow: { d: "M23,1 L30,5 L23,9 z", filled: true },
  triangle: { d: "M22,1 L30,5 L22,9 z", filled: false },
  diamond: { d: "M18,5 L24,2 L30,5 L24,8 z", filled: false },
  "diamond-filled": { d: "M18,5 L24,2 L30,5 L24,8 z", filled: true },
};

/**
 * Small preview of a relation's line, drawn the way the edge itself is drawn
 *
 * @param {Object} props
 * @param {string} props.relationKey Relation to preview
 * @returns {JSX.Element}
 */
export function RelationPreview({ relationKey }) {
  const { marker, dashed, thick } = RELATIONS[relationKey];
  const shape = MARKER_SHAPES[marker];
  const lineEnd = { arrow: 24, triangle: 22, diamond: 18 }[
    marker?.replace("-filled", "")
  ];
  return (
    <svg
      className="relation-preview"
      viewBox="0 0 32 10"
      width="32"
      height="10"
      aria-hidden="true"
    >
      <line
        x1="2"
        y1="5"
        x2={lineEnd ?? 30}
        y2="5"
        stroke="currentColor"
        strokeWidth={thick ? 3 : 1.5}
        strokeDasharray={dashed ? "4 3" : undefined}
      />
      {shape && (
        <path
          d={shape.d}
          fill={shape.filled ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
