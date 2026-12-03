import { useEffect, useRef, useState } from "react";
import { nextClassName } from "../../editing/applyEditToGraph";
import { isRenaming } from "../../editing/gestures/inlineRename";
import { AcceptChangeButton } from "../renderer/AcceptChangeButton";
import { useInlineRename } from "../renderer/useInlineRename";
import { CloseIcon } from "./icons";

const COMMIT_DEBOUNCE_MS = 300;

/**
 * Menu with fill and text color pickers for a class
 *
 * Changes are committed after a short pause, because a native color input fires onChange
 * continuously while the user drags inside the picker. Clicking outside the menu closes it.
 *
 * @param {Object} props
 * @param {Object} props.style Current style of the class
 * @param {(style: Object) => void} props.onChangeStyle Called with the new style of the class
 * @param {() => void} props.onClose Called when the user clicks outside the menu
 * @returns {JSX.Element}
 */
function ClassStyleMenu({ style, onChangeStyle, onClose }) {
  const menuRef = useRef(null);
  const commitTimerRef = useRef(null);
  const [localStyle, setLocalStyle] = useState(style);

  useEffect(() => {
    setLocalStyle(style);
  }, [style]);

  useEffect(() => {
    const onDocumentClick = (event) => {
      if (!menuRef.current?.contains(event.target)) onClose();
    };
    document.addEventListener("mousedown", onDocumentClick);
    return () => document.removeEventListener("mousedown", onDocumentClick);
  }, [onClose]);

  const applyChange = (nextStyle) => {
    setLocalStyle(nextStyle);
    clearTimeout(commitTimerRef.current);
    commitTimerRef.current = setTimeout(
      () => onChangeStyle(nextStyle),
      COMMIT_DEBOUNCE_MS,
    );
  };

  return (
    <div
      ref={menuRef}
      className="class-style-menu"
      onClick={(event) => event.stopPropagation()}
    >
      <label>
        Fill
        <input
          type="color"
          value={localStyle.fill ?? "#ffffff"}
          onChange={(event) =>
            applyChange({ ...localStyle, fill: event.target.value })
          }
        />
      </label>
      <label>
        Text
        <input
          type="color"
          value={localStyle.color ?? "#000000"}
          onChange={(event) =>
            applyChange({ ...localStyle, color: event.target.value })
          }
        />
      </label>
    </div>
  );
}

/**
 * Row of the legend with a class's swatch, name and delete button
 *
 * @param {Object} props
 * @param {Object} props.classDef Class to show
 * @param {(command: Object) => void} [props.onEdit] Applies an edit command (if any), read-only without it
 * @param {boolean} props.styleMenuOpen Whether the style menu of the class is open
 * @param {() => void} props.onOpenStyleMenu Called when the user clicks the swatch
 * @param {() => void} props.onCloseStyleMenu Called when the style menu closes
 * @param {boolean} props.renaming Whether the class name is being edited
 * @param {() => void} props.onStartRename Called when the user double clicks the class name
 * @param {(value: string) => void} props.onCommitRename Called with the new class name
 * @param {() => void} props.onDelete Called when the user deletes the class
 * @param {string} [props.mark] Whether a diff added, removed or changed the class (if any)
 * @param {Object} [props.before] The class before a diff changed it (if any)
 * @param {() => void} [props.onAccept] Accepts the diff's change to the class (if any)
 * @returns {JSX.Element}
 */
function LegendRow({
  classDef,
  mark,
  before,
  onAccept,
  onEdit,
  styleMenuOpen,
  onOpenStyleMenu,
  onCloseStyleMenu,
  renaming,
  onStartRename,
  onCommitRename,
  onDelete,
}) {
  return (
    <div className={mark ? `legend-row legend-row-${mark}` : "legend-row"}>
      {before && (
        <span
          className="legend-swatch legend-swatch-before"
          title="Style before the change"
          style={{
            backgroundColor: before.style?.fill,
            borderColor: before.style?.stroke,
          }}
        />
      )}
      <span
        className="legend-swatch"
        style={{
          backgroundColor: classDef.style.fill,
          borderColor: classDef.style.stroke,
        }}
        onClick={() => onEdit && onOpenStyleMenu()}
      />
      {renaming ? (
        <input
          className="legend-label-input"
          defaultValue={classDef.name}
          autoFocus
          onFocus={(event) => event.target.select()}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.target.blur();
          }}
          onBlur={(event) => onCommitRename(event.target.value)}
        />
      ) : (
        <span
          className="legend-label"
          onDoubleClick={() => onEdit && onStartRename()}
        >
          {classDef.name}
        </span>
      )}
      {onAccept && <AcceptChangeButton onAccept={onAccept} />}
      {onEdit && (
        <button
          type="button"
          className="legend-delete"
          onClick={onDelete}
          aria-label={`Delete style class ${classDef.name}`}
          title="Delete style class"
        >
          <CloseIcon />
        </button>
      )}
      {styleMenuOpen && (
        <ClassStyleMenu
          style={classDef.style}
          onChangeStyle={(style) =>
            onEdit({
              kind: "setClassStyle",
              name: classDef.name,
              fill: style.fill,
              color: style.color,
            })
          }
          onClose={onCloseStyleMenu}
        />
      )}
    </div>
  );
}

/**
 * Legend with the classes of a diagram
 *
 * Shows every class the diagram defines, also the ones no node uses. With editing, classes can be
 * restyled, renamed and deleted, and a "New" row at the bottom adds a class. With differences, each
 * added, removed or changed class is marked, a changed class shows its style from before, and each
 * class change can be accepted on its own.
 *
 * @param {Object} props
 * @param {Object[]} props.classDefs Classes defined in the diagram
 * @param {(command: Object) => void} [props.onEdit] Applies an edit command (if any), read-only without it
 * @param {Object} [props.changes] Differences shown on the diagram (if any)
 * @returns {JSX.Element|null}
 */
export function Legend({ classDefs, onEdit, changes }) {
  const [openStyleMenuFor, setOpenStyleMenuFor] = useState(null);
  const rename = useInlineRename(onEdit);

  if (classDefs.length === 0 && !onEdit) return null;

  // Clicking the swatch of the "New" row adds a class and opens its style menu, double clicking
  // its label adds a class and renames it. The two are on separate elements, because the clicks
  // of a double click would also trigger the swatch and add more classes.
  const addClass = () => {
    const name = nextClassName(classDefs);
    onEdit({ kind: "addClass", name });
    return name;
  };
  const addAndOpenStyle = () => setOpenStyleMenuFor(addClass());
  const addAndRename = () =>
    rename.send({ type: "open", target: { kind: "class", id: addClass() } });

  return (
    <div className="legend-panel">
      {classDefs.map((classDef) => (
        <LegendRow
          key={classDef.name}
          classDef={classDef}
          mark={changes?.marks.classDefs?.get(classDef.name)}
          before={changes?.before.classDefs?.get(classDef.name)}
          onAccept={
            changes?.onAccept && changes.marks.classDefs?.has(classDef.name)
              ? () => changes.onAccept({ kind: "classDef", id: classDef.name })
              : undefined
          }
          onEdit={onEdit}
          styleMenuOpen={openStyleMenuFor === classDef.name}
          onOpenStyleMenu={() => setOpenStyleMenuFor(classDef.name)}
          onCloseStyleMenu={() => setOpenStyleMenuFor(null)}
          renaming={isRenaming(rename.current, "class", classDef.name)}
          onStartRename={() =>
            rename.send({
              type: "open",
              target: { kind: "class", id: classDef.name },
            })
          }
          onCommitRename={(value) => rename.send({ type: "commit", value })}
          onDelete={() => {
            onEdit({ kind: "deleteClass", name: classDef.name });
            if (openStyleMenuFor === classDef.name) setOpenStyleMenuFor(null);
            if (isRenaming(rename.current, "class", classDef.name))
              rename.send({ type: "cancel" });
          }}
        />
      ))}
      {onEdit && (
        <div className="legend-row">
          <span
            className="legend-swatch"
            style={{ backgroundColor: "#ffffff" }}
            onClick={addAndOpenStyle}
          />
          <span className="legend-label" onDoubleClick={addAndRename}>
            New
          </span>
        </div>
      )}
    </div>
  );
}
