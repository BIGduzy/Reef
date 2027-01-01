import { useState } from "react";
import { StyleMenu } from "../ui/StyleMenu";
import { ColorIcon } from "../ui/icons";

// Style of something without colors of its own.
const NONE = {};

/**
 * Hex color of a color, for a color input, which takes no other
 *
 * @param {string} color Hex color, or the name of a CSS variable that has one
 * @returns {string}
 */
function hexColor(color) {
  const value = color.startsWith("--")
    ? getComputedStyle(document.documentElement).getPropertyValue(color).trim()
    : color;
  return /^#[0-9a-f]{6}$/i.test(value) ? value : "#888888";
}

/**
 * Button that opens a menu to give something in a C4 diagram colors of its own, or take them away
 *
 * The menu starts with the colors it is drawn with.
 *
 * @param {Object} props
 * @param {{key: string, name: string, drawn: string}[]} props.fields Colors to pick, each with its
 * key in the style, its name, and the color it is drawn with when it has none of its own, as a hex
 * color or the name of a CSS variable
 * @param {Object|null} props.ownStyle Colors it has of its own (if any)
 * @param {(colors: Object) => void} props.onSet Called with the colors that were picked
 * @param {() => void} props.onReset Called when the user takes its own colors away
 * @returns {JSX.Element}
 */
export function C4ColorPicker({ fields, ownStyle, onSet, onReset }) {
  const [isOpen, setIsOpen] = useState(false);
  const hasOwn = fields.some(({ key }) => ownStyle?.[key]);
  return (
    <div className="c4-color-picker">
      <button
        type="button"
        className="inspector-action"
        onClick={() => setIsOpen(true)}
        aria-label="Colors"
        title="Colors"
      >
        <ColorIcon />
      </button>
      {isOpen && (
        <StyleMenu
          style={ownStyle ?? NONE}
          fields={fields.map(({ key, name, drawn }) => ({
            key,
            name,
            fallback: hexColor(drawn),
          }))}
          onChangeStyle={(style) =>
            onSet(
              Object.fromEntries(
                fields
                  .filter(({ key }) => style[key] !== ownStyle?.[key])
                  .map(({ key }) => [key, style[key]]),
              ),
            )
          }
          onClose={() => setIsOpen(false)}
        >
          {hasOwn && (
            <button
              type="button"
              className="c4-color-reset"
              onClick={() => {
                onReset();
                setIsOpen(false);
              }}
            >
              Reset
            </button>
          )}
        </StyleMenu>
      )}
    </div>
  );
}
