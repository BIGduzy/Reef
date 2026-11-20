import { AcceptChangeButton } from "./AcceptChangeButton";

/**
 * Box drawn around the nodes in a subgraph, with the subgraph's title
 *
 * A title that changed shows its base version struck through before it. A subgraph that is a
 * change in a diff can have a button that accepts the change.
 *
 * @param {Object} props
 * @param {Object} props.data
 * @param {string} props.data.label Title of the subgraph
 * @param {string} [props.data.labelBefore] Title before a change (if any)
 * @param {() => void} [props.data.accept] Accepts the change the subgraph is (if any)
 * @returns {JSX.Element}
 */
export function SubgraphBox({ data }) {
  const hasNewTitle =
    data.labelBefore !== undefined && data.labelBefore !== data.label;
  return (
    <div className="subgraph-box">
      <span className="subgraph-title">
        {hasNewTitle && (
          <span className="subgraph-title-before">{data.labelBefore}</span>
        )}
        {data.label}
        {data.accept && <AcceptChangeButton onAccept={data.accept} />}
      </span>
    </div>
  );
}
