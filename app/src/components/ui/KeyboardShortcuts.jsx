import { KEYMAP } from "../../editing/keymap";
import { CloseIcon } from "./icons";

/**
 * List of the graph editor's keyboard shortcuts
 *
 * @param {Object} props
 * @param {() => void} props.onClose Called when the user closes the list
 * @returns {JSX.Element}
 */
export function KeyboardShortcuts({ onClose }) {
  return (
    <section
      className="keyboard-shortcuts nowheel"
      aria-label="Keyboard shortcuts"
    >
      <header className="keyboard-shortcuts-header">
        <span>Keyboard shortcuts</span>
        <button
          type="button"
          className="keyboard-shortcuts-close"
          aria-label="Close keyboard shortcuts"
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </header>
      <dl>
        {KEYMAP.map((binding) => (
          <div key={binding.action} className="keyboard-shortcuts-row">
            <dt>
              <kbd>{binding.label}</kbd>
            </dt>
            <dd>{binding.description}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
