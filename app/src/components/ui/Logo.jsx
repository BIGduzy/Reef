/**
 * Reef logo, a coral branch with three branches
 *
 * Drawn in the current CSS color.
 *
 * @param {Object} props
 * @param {string} [props.className] CSS class of the logo (if any)
 * @returns {JSX.Element}
 */
export function Logo({ className }) {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M16 28 V16" />
      <path d="M16 20 Q11 20 9 12" />
      <path d="M16 14 Q21 14 23 6" />
      <path d="M16 24 Q12 24 10 20" />
    </svg>
  );
}
