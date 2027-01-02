import { Handle, Position, useConnection } from "@xyflow/react";
import { useEffect, useRef } from "react";
import { ChangeButtons } from "./ChangeButtons";
import { InPlaceField } from "./ClassBox";
import { handleClassName } from "./GraphNode";
import { ViewLink } from "./ViewLink";
import { useDoubleClick } from "./useDoubleClick";

// Arrow shown in a subgraph's title for each direction its content flows in.
const DIRECTION_ARROWS = { TB: "↓", TD: "↓", BT: "↑", LR: "→", RL: "←" };

/**
 * Box drawn around the nodes in a subgraph, with the subgraph's title
 *
 * A title that changed shows its base version struck through before it. A subgraph that is a
 * change in a diff can have buttons to accept or reject the change.
 *
 * In a diagram whose subgraphs can be edited, clicking the box selects the subgraph, and
 * double-clicking its title renames the subgraph in place. Relations can be dragged out of the
 * title and dropped onto it, to and from the whole subgraph. A drag on the rest of the box still
 * pans the canvas, and the nodes in the box are above it.
 *
 * @param {Object} props
 * @param {string} props.id Id of the subgraph
 * @param {Object} props.data
 * @param {string} props.data.label Title of the subgraph
 * @param {string} [props.data.labelBefore] Title before a change (if any)
 * @param {string[]} [props.data.lines] Lines below the title, such as a boundary's type (if any)
 * @param {boolean} [props.data.isBoundary] Whether it is a boundary of a C4 diagram
 * @param {Object} [props.data.reviewActions] Actions to accept or reject the subgraph change (if any)
 * @param {Object} [props.data.style] Fill and stroke of the subgraph (if any)
 * @param {string|null} [props.data.direction] Direction the subgraph's content flows in (if any)
 * @param {boolean} [props.data.editable] Whether the subgraph can be edited
 * @param {boolean} [props.data.selected] Whether the subgraph is selected
 * @param {boolean} [props.data.renaming] Whether its title is being edited
 * @param {() => void} [props.data.select] Selects the subgraph
 * @param {() => void} [props.data.startRename] Starts editing its title
 * @param {(value: string) => void} [props.data.commitRename] Sets the edited title
 * @param {() => void} [props.data.cancelRename] Stops editing the title without a change
 * @returns {JSX.Element}
 */
export function SubgraphBox({ id, data }) {
  const fieldRef = useRef(null);
  const hasNewTitle =
    data.labelBefore !== undefined && data.labelBefore !== data.label;
  const onDoubleClick = useDoubleClick(`subgraph:${id}`, () =>
    data.startRename?.(),
  );
  const { connectingFrom, isOrigin } = useConnection((connection) => ({
    connectingFrom: connection.inProgress ? connection.fromHandle?.type : null,
    isOrigin: connection.inProgress && connection.fromHandle?.nodeId === id,
  }));
  const activeHandleType = connectingFrom === "source" ? "target" : "source";

  // React Flow's pane stops a click outside the field from blurring it, so the title is committed
  // when the subgraph is deselected.
  useEffect(() => {
    if (data.selected || !data.renaming) return;
    data.commitRename(fieldRef.current?.value ?? data.label);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.selected]);

  const style = data.style && {
    "--subgraph-fill": data.style.fill,
    "--subgraph-stroke": data.style.stroke,
    color: data.style.color,
    "--boundary-color": data.isBoundary ? data.style.color : undefined,
  };
  const arrow = DIRECTION_ARROWS[data.direction];
  return (
    <div
      className={[
        "subgraph-box",
        data.isBoundary && "subgraph-box-boundary",
        data.editable && "subgraph-box-editable",
      ]
        .filter(Boolean)
        .join(" ")}
      style={style}
      onClick={(event) => {
        if (!data.editable) return;
        event.stopPropagation();
        data.select();
      }}
    >
      {data.link && !data.renaming && !connectingFrom && (
        <ViewLink link={data.link} label={data.label} />
      )}
      <span
        className={[
          "subgraph-title",
          data.editable && "subgraph-title-editable nopan",
        ]
          .filter(Boolean)
          .join(" ")}
        onClick={(event) => {
          if (!data.editable) return;
          event.stopPropagation();
          data.select();
          onDoubleClick();
        }}
      >
        {data.editable && (
          <Handle
            type="target"
            position={Position.Top}
            className={handleClassName(
              true,
              "target",
              activeHandleType,
              isOrigin,
            )}
            isConnectableStart={false}
            isConnectableEnd
          />
        )}
        {hasNewTitle && (
          <span className="subgraph-title-before">{data.labelBefore}</span>
        )}
        {data.renaming ? (
          <InPlaceField
            value={data.label}
            className="subgraph-title-field"
            onCommit={data.commitRename}
            onCancel={data.cancelRename}
            fieldRef={fieldRef}
          />
        ) : (
          data.label
        )}
        {arrow && (
          <span
            className="subgraph-direction"
            title={`Flows ${data.direction}`}
          >
            {arrow}
          </span>
        )}
        {data.reviewActions && <ChangeButtons actions={data.reviewActions} />}
        {data.editable && (
          <Handle
            type="source"
            position={Position.Bottom}
            className={handleClassName(
              true,
              "source",
              activeHandleType,
              isOrigin,
            )}
            isConnectableStart
            isConnectableEnd
          />
        )}
      </span>
      {data.lines?.length > 0 && (
        <div className="subgraph-lines">
          {data.lines.map((line, i) => (
            <div key={i} title={line}>
              {line}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
