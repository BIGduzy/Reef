/**
 * Optional external destination provided by a document.
 * @param {Object} props
 * @param {{url:string,title:string}} [props.link] Link label and absolute address
 * @returns {JSX.Element|null}
 */
export function ExternalLink({ link }) {
  if (!link?.title || !URL.canParse(link.url)) return null;
  const url = new URL(link.url);
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    return null;
  return (
    <a
      className="external-link nodrag nopan"
      href={url.href}
      target="_blank"
      rel="noopener noreferrer"
      title={url.href}
      aria-label={link.title}
    >
      <span>{link.title}</span>
      <svg
        viewBox="0 0 16 16"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M9 2h5v5M14 2 7 9M6 3H3a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-3" />
      </svg>
    </a>
  );
}
