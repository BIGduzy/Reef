import { C4_NODE_TYPES } from "../../domain/c4";
import { C4_BOX, c4ElementText } from "../../domain/geometry/drawnGeometry";
import { InPlaceField } from "./ClassBox";

/**
 * Outline of an element of a C4 diagram, which fills its box
 *
 * A person is a box with a head on it, a database a cylinder, a queue a cylinder on its side, and
 * anything else a box.
 *
 * @param {Object} props
 * @param {string} props.type Node type of the element
 * @param {string|null} props.store Kind of store the element is (if any), db or queue
 * @param {number} props.width Width of the box
 * @param {number} props.height Height of the box
 * @returns {JSX.Element}
 */
export function C4ShapeOutline({ type, store, width, height }) {
  return (
    <svg className="c4-shape" width={width} height={height} aria-hidden="true">
      {outlineOf(type, store, width, height)}
    </svg>
  );
}

/**
 * Parts of an element's outline
 *
 * @param {string} type Node type of the element
 * @param {string|null} store Kind of store the element is (if any)
 * @param {number} width Width of the box
 * @param {number} height Height of the box
 * @returns {JSX.Element}
 */
function outlineOf(type, store, width, height) {
  const inset = 0.75;
  const right = width - inset;
  const bottom = height - inset;
  if (type === C4_NODE_TYPES.Person) {
    const radius = C4_BOX.headHeight / 2;
    const top = C4_BOX.headHeight - 6;
    return (
      <>
        <rect
          x={inset}
          y={top}
          width={right - inset}
          height={bottom - top}
          rx={16}
        />
        <circle cx={width / 2} cy={radius + inset} r={radius} />
      </>
    );
  }
  if (store === "db") {
    const curve = C4_BOX.capHeight / 2;
    const top = inset + curve;
    const low = bottom - curve;
    const across = (width - 2 * inset) / 2;
    const arc = (x, y, sweep) => `A${across},${curve} 0 0 ${sweep} ${x},${y}`;
    return (
      <>
        <path
          d={`M${inset},${top} ${arc(right, top, 1)} V${low} ${arc(inset, low, 1)} Z`}
        />
        <path
          className="c4-shape-line"
          d={`M${inset},${top} ${arc(right, top, 0)}`}
        />
      </>
    );
  }
  if (store === "queue") {
    const curve = C4_BOX.capWidth / 2;
    const left = inset + curve;
    const end = right - curve;
    const down = (height - 2 * inset) / 2;
    const arc = (x, y, sweep) => `A${curve},${down} 0 0 ${sweep} ${x},${y}`;
    return (
      <>
        <path
          d={`M${left},${inset} H${end} ${arc(end, bottom, 1)} H${left} ${arc(left, inset, 1)} Z`}
        />
        <path
          className="c4-shape-line"
          d={`M${end},${inset} ${arc(end, bottom, 0)}`}
        />
      </>
    );
  }
  return (
    <rect
      x={inset}
      y={inset}
      width={right - inset}
      height={bottom - inset}
      rx={6}
    />
  );
}

/**
 * Text of an element of a C4 diagram, its label with its type and description (if any) below it
 *
 * Only the label can be edited in place.
 *
 * @param {Object} props
 * @param {Object} props.data Element, rename state and callbacks of the node
 * @param {Object} props.fieldRef Ref for the field while the label is edited
 * @returns {JSX.Element}
 */
export function C4Element({ data, fieldRef }) {
  const text = c4ElementText(data);
  const isPerson = data.type === C4_NODE_TYPES.Person;
  return (
    <div
      className="c4-element"
      style={isPerson ? { paddingTop: C4_BOX.headHeight } : undefined}
    >
      {data.renaming ? (
        <InPlaceField
          value={data.label}
          multiline={data.label.includes("\n")}
          className="graph-node-label-input"
          onCommit={data.commitRename}
          onCancel={data.cancelRename}
          fieldRef={fieldRef}
        />
      ) : (
        <span
          className="graph-node-label"
          style={{ lineHeight: `${C4_BOX.labelLineHeight}px` }}
        >
          {text.label}
        </span>
      )}
      <span
        className="c4-element-type"
        style={{ lineHeight: `${C4_BOX.smallLineHeight}px` }}
      >
        {text.type}
      </span>
      {text.description && (
        <span
          className="c4-element-description"
          style={{
            lineHeight: `${C4_BOX.smallLineHeight}px`,
            marginTop: C4_BOX.descriptionGap,
          }}
        >
          {text.description}
        </span>
      )}
    </div>
  );
}

/**
 * Type line and description an element had before a change, for those that changed, below its box
 *
 * @param {Object} props
 * @param {Object} props.before Element before the change
 * @param {Object} props.now Element after the change
 * @returns {JSX.Element}
 */
export function C4DetailsBefore({ before, now }) {
  const [was, is] = [c4ElementText(before), c4ElementText(now)];
  return (
    <span className="c4-details-before">
      {["type", "description"]
        .filter((part) => was[part] !== is[part])
        .map((part) => (
          <span key={part}>{was[part] || `no ${part}`}</span>
        ))}
    </span>
  );
}
