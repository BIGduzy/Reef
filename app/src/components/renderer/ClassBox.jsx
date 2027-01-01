import { useEffect, useRef } from "react";
import { memberParts, shownMember } from "../../domain/classDiagram";

/**
 * Members of one part of a class box, with static members underlined and abstract ones in italics
 *
 * In a diff, added members are marked and removed ones are shown struck through.
 *
 * @param {Object} props
 * @param {string[]} props.members Members as written in Mermaid
 * @param {Object[]} [props.diff] Members marked as kept, added or removed (if the class changed)
 * @param {boolean} props.isMethod Whether the members are methods
 * @returns {JSX.Element[]}
 */
function MemberLines({ members, diff, isMethod }) {
  const lines = diff ?? members.map((text) => ({ kind: "kept", text }));
  return lines.map(({ kind, text: member }, i) => {
    const { text, isStatic, isAbstract } = memberParts(member);
    const className = [
      "class-box-member",
      isStatic && "is-static",
      isAbstract && "is-abstract",
      kind !== "kept" && `is-${kind}`,
    ]
      .filter(Boolean)
      .join(" ");
    return (
      <div key={i} className={className}>
        {shownMember(text, isMethod)}
      </div>
    );
  });
}

/**
 * Text field that edits a value in place
 *
 * Enter commits a single-line field, Ctrl+Enter or Cmd+Enter a multi-line one, and Escape cancels.
 * Shift+Enter does nothing in a single-line field, which has no lines to add.
 * Leaving the field commits it. Clicks on it don't reach the canvas.
 *
 * @param {Object} props
 * @param {string} props.value Value to start from
 * @param {boolean} [props.multiline] Whether the value has one line per item
 * @param {string} props.className Class name of the field
 * @param {(value: string) => void} props.onCommit Called with the edited value
 * @param {() => void} props.onCancel Called when the edit is cancelled
 * @param {Object} props.fieldRef Ref that gets the field, so the value can be read when the node is
 * deselected
 * @returns {JSX.Element}
 */
export function InPlaceField({
  value,
  multiline = false,
  className,
  onCommit,
  onCancel,
  fieldRef,
}) {
  const Field = multiline ? "textarea" : "input";
  const ownRef = useRef(null);
  const ref = fieldRef ?? ownRef;
  useEffect(() => {
    if (multiline) ref.current?.focus();
  }, [multiline, ref]);
  return (
    <Field
      ref={ref}
      data-in-place-field
      className={`${className} nodrag nopan nowheel`}
      defaultValue={value}
      autoFocus
      rows={multiline ? Math.max(value.split("\n").length, 2) : undefined}
      onFocus={(event) => {
        if (!multiline) event.target.select();
      }}
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") onCancel();
        const commits = multiline
          ? event.key === "Enter" && (event.ctrlKey || event.metaKey)
          : event.key === "Enter" && !event.shiftKey;
        if (commits) event.target.blur();
      }}
      onBlur={(event) => onCommit(event.target.value)}
    />
  );
}

/**
 * Inside of a class box, with the stereotypes and name, then the attributes, then the methods
 *
 * Each part can be edited in place, the name in a single-line field, the attributes and the methods
 * one member per line.
 *
 * @param {Object} props
 * @param {Object} props.data Class, edit state and callbacks of the node
 * @param {Object} props.fieldRef Ref for the field being edited (if any)
 * @returns {JSX.Element}
 */
export function ClassBox({ data, fieldRef }) {
  const editing = data.editingPart;
  const name = data.generic ? `${data.label}<${data.generic}>` : data.label;
  // A class without members can be drawn as its header only, unless its members are being edited.
  const hidesMembers =
    data.hidesEmptyMembers &&
    !data.attributes?.length &&
    !data.methods?.length &&
    editing !== "attributes" &&
    editing !== "methods";
  const part = (key, members, diff) => (
    <div className="class-box-part" data-part={key}>
      {editing === key ? (
        <InPlaceField
          value={members.join("\n")}
          multiline
          className="class-box-field"
          onCommit={data.commitRename}
          onCancel={data.cancelRename}
          fieldRef={fieldRef}
        />
      ) : (
        <MemberLines
          members={members}
          diff={diff}
          isMethod={key === "methods"}
        />
      )}
    </div>
  );
  return (
    <div className="class-box">
      <div className="class-box-header" data-part="name">
        {(data.annotations ?? []).map((a) => (
          <div key={a} className="class-box-stereotype">
            «{a}»
          </div>
        ))}
        {editing === "name" ? (
          <InPlaceField
            value={name}
            className="class-box-name-field"
            onCommit={data.commitRename}
            onCancel={data.cancelRename}
            fieldRef={fieldRef}
          />
        ) : (
          <div className="class-box-name">{name}</div>
        )}
      </div>
      {!hidesMembers &&
        part("attributes", data.attributes ?? [], data.memberDiff?.attributes)}
      {!hidesMembers &&
        part("methods", data.methods ?? [], data.memberDiff?.methods)}
    </div>
  );
}

/**
 * Part of a class box a click landed on, from the click's height
 *
 * The node's connection handle covers the whole box while editing, so the click itself lands on the
 * handle.
 *
 * @param {MouseEvent} event Click on the node
 * @returns {string|null} The name, attributes or methods, or null outside a class box
 */
export function clickedPart(event) {
  const parts = event.currentTarget.querySelectorAll?.("[data-part]") ?? [];
  for (const part of parts) {
    const box = part.getBoundingClientRect();
    if (event.clientY >= box.top && event.clientY <= box.bottom)
      return part.dataset.part;
  }
  return null;
}
