/**
 * Box drawn around the nodes in a subgraph, with the subgraph's title
 *
 * @param {Object} props
 * @param {Object} props.data
 * @param {string} props.data.label Title of the subgraph
 * @returns {JSX.Element}
 */
export function SubgraphBox({ data }) {
  return (
    <div className="subgraph-box">
      <span className="subgraph-title">{data.label}</span>
    </div>
  );
}
