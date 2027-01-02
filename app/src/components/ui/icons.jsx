/**
 * Trash can icon
 *
 * @returns {JSX.Element}
 */
export function TrashIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="currentColor"
    >
      <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" />
    </svg>
  );
}

/**
 * Icon of an eye with a line through it, for hiding something in a view
 *
 * @returns {JSX.Element}
 */
export function HideIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M4 20 20 4" />
    </svg>
  );
}

/**
 * Icon of four corners around a small square, for fitting the view to the content
 *
 * @returns {JSX.Element}
 */
export function FitViewIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4 9 V5 H8" />
      <path d="M20 9 V5 H16" />
      <path d="M4 15 V19 H8" />
      <path d="M20 15 V19 H16" />
      <rect x="9" y="9" width="6" height="6" rx="1" />
    </svg>
  );
}

/**
 * Cross icon
 *
 * @returns {JSX.Element}
 */
export function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="currentColor"
    >
      <path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
    </svg>
  );
}

/**
 * Note icon, a sheet with a folded corner
 *
 * @returns {JSX.Element}
 */
export function NoteIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    >
      <path d="M5 3h10l4 4v14H5z" />
      <path d="M15 3v4h4" />
      <path d="M8 12h8M8 16h5" />
    </svg>
  );
}

/**
 * Icon of two opposite arrows, for swapping the ends of a relation
 *
 * @returns {JSX.Element}
 */
export function FlipIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 8h14l-4-4M20 16H6l4 4" />
    </svg>
  );
}

/**
 * Icon of a line with an arrowhead at both ends, for a relation with a marker at both ends
 *
 * @returns {JSX.Element}
 */
export function BothEndsIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4" />
    </svg>
  );
}

/**
 * Icon of an arrow leaving a dashed box, for taking content out of a subgraph
 *
 * @returns {JSX.Element}
 */
export function UngroupIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d="M14 3H6a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3v-8"
        strokeDasharray="3 3"
      />
      <path d="M10 14L21 3M15 3h6v6" />
    </svg>
  );
}

/**
 * Icon of a dashed box around a small box, for putting something in a new subgraph
 *
 * @returns {JSX.Element}
 */
export function GroupIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <rect x="3" y="3" width="18" height="18" rx="3" strokeDasharray="3 3" />
      <rect x="8" y="8" width="8" height="8" rx="1" />
    </svg>
  );
}

/**
 * Icon of a filled circle with an arrow out of it, for a transition from the start
 *
 * @returns {JSX.Element}
 */
export function StartIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="6" cy="12" r="3.5" fill="currentColor" />
      <path d="M10 12h11M17 8l4 4-4 4" />
    </svg>
  );
}

/**
 * Icon of an arrow into a ringed circle, for a transition to the end
 *
 * @returns {JSX.Element}
 */
export function EndIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12h10M8 8l4 4-4 4" />
      <circle cx="18" cy="12" r="4.5" />
      <circle cx="18" cy="12" r="2" fill="currentColor" stroke="none" />
    </svg>
  );
}

/**
 * Icon of a cylinder, for a database
 *
 * @returns {JSX.Element}
 */
export function DatabaseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 6c0-4 16-4 16 0v12c0 4-16 4-16 0z" />
      <path d="M4 6c0 4 16 4 16 0" />
    </svg>
  );
}

/**
 * Icon of a cylinder on its side, for a queue
 *
 * @returns {JSX.Element}
 */
export function QueueIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 5h12c4 0 4 14 0 14H6C2 19 2 5 6 5z" />
      <path d="M18 5c-4 0-4 14 0 14" />
    </svg>
  );
}

/**
 * Icon of a globe, for an element that is external
 *
 * @returns {JSX.Element}
 */
export function ExternalIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18" />
    </svg>
  );
}

/**
 * Icon of a drop, for colors
 *
 * @returns {JSX.Element}
 */
export function ColorIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z" />
      <path d="M12 17a3 3 0 0 0 3-3" />
    </svg>
  );
}

/**
 * Icon of an arrow up to a line, for moving a step earlier
 *
 * @returns {JSX.Element}
 */
export function EarlierIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 20V8M7 13l5-5 5 5M5 4h14" />
    </svg>
  );
}

/**
 * Icon of a box with a plus, for adding an element
 *
 * @returns {JSX.Element}
 */
export function AddElementIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M12 9v6M9 12h6" />
    </svg>
  );
}

/**
 * Icon of an arrow down to a line, for moving a step later
 *
 * @returns {JSX.Element}
 */
export function LaterIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 4v12M7 11l5 5 5-5M5 20h14" />
    </svg>
  );
}
