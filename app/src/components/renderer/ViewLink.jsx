/**
 * Follow a bridge link without selecting the item. On linked nodes a separate
 * button still selects the node for inspection and inline editing.
 *
 * @param {Object} props
 * @param {{title: string, open: Function}} props.link Linked view
 * @param {string} props.label Item name
 * @param {Function} [props.inspect] Select the item
 * @returns {JSX.Element}
 */
export function ViewLink({ link, label, inspect }) {
  return (
    <span
      className="view-link nodrag nopan"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        title={"Open " + link.title}
        aria-label={label + " · Open " + link.title}
        onClick={link.open}
      >
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 15 15 5M5 5h10v10" />
        </svg>
      </button>
      {inspect && (
        <button
          type="button"
          className="view-inspect"
          title={"Inspect " + label}
          aria-label={"Inspect " + label}
          onClick={(event) => {
            event.currentTarget.blur();
            inspect();
          }}
        >
          <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <circle cx="4" cy="10" r="1.7" />
            <circle cx="10" cy="10" r="1.7" />
            <circle cx="16" cy="10" r="1.7" />
          </svg>
        </button>
      )}
    </span>
  );
}
