// A small coral-branch mark: a trunk with three branches, drawn as strokes
// so it reads clean at small sizes. Uses currentColor so it follows whatever
// color the surrounding CSS sets (the app bar uses --accent).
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
  )
}
