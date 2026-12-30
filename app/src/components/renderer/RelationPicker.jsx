import { Panel, ViewportPortal } from "@xyflow/react";

/**
 * Center of a node box
 *
 * @param {Object} box Node box anchored at its top-left
 * @returns {{x: number, y: number}}
 */
function centerOf(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Preview of a relation whose target is picked with the keyboard, with a hint about the keys
 *
 * Draws a dashed line from the source to the target, and says whether the rules allow the
 * relation. Goes inside the view's React Flow.
 *
 * @param {Object} props
 * @param {Object} props.source Box and label of the node the relation starts at
 * @param {Object} props.target Box and label of the node the relation would end at
 * @param {string} [props.originalTarget] Original target of the relation being moved (if any)
 * @param {boolean} props.isAllowed Whether the rules allow the relation
 * @returns {JSX.Element}
 */
export function RelationPicker({ source, target, originalTarget, isAllowed }) {
  const moving = originalTarget !== undefined;
  const from = centerOf(source.box);
  const to = centerOf(target.box);
  return (
    <>
      <ViewportPortal>
        <svg
          className={
            isAllowed ? "relation-picker" : "relation-picker is-refused"
          }
          aria-hidden="true"
        >
          <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
        </svg>
      </ViewportPortal>
      <Panel
        position="top-center"
        className="relation-picker-hint"
        role="status"
      >
        {moving && (
          <span>
            Move the relation{" "}
            <b>
              {source.label} → {originalTarget}
            </b>
          </span>
        )}
        {isAllowed && moving ? (
          <span>
            Target <b>{target.label}</b>
          </span>
        ) : isAllowed ? (
          <span>
            Connect <b>{source.label}</b> to <b>{target.label}</b>
          </span>
        ) : (
          <span>
            <b>{source.label}</b> can't connect to <b>{target.label}</b>
          </span>
        )}
        <span className="relation-picker-keys">
          Arrow keys pick · Enter {moving ? "moves" : "connects"} · Escape
          cancels
        </span>
      </Panel>
    </>
  );
}
