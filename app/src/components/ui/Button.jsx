/**
 * Square icon button
 *
 * @param {Object} props
 * @param {JSX.Element} props.icon Icon to show
 * @param {string} [props.color] CSS color of the icon (if any), the muted ink color without it
 * @param {() => void} props.action Called when the user clicks the button
 * @param {string} props.title Tooltip of the button
 * @returns {JSX.Element}
 */
export function Button({ icon, color, action, title }) {
  return (
    <button
      type="button"
      className="button"
      style={color ? { color } : undefined}
      title={title}
      onClick={action}
    >
      {icon}
    </button>
  );
}
