import { ReactFlowProvider } from "@xyflow/react";
import mermaid from "mermaid";
import { renderToStaticMarkup } from "react-dom/server";
import { drawnRoutes, drawnSizes } from "../../domain/geometry/drawnGeometry";
import { routePath } from "../../domain/geometry/routePath";
import { DEFAULT_ENGINES } from "../../domain/layout";
import { parse } from "../../domain/mermaid";
import { editSource } from "../../pipeline/editSource";
import { runPipeline } from "../../pipeline/runPipeline";
import {
  DiagramTitle,
  drawnStyle,
  relationParts,
  subgraphDepth,
  subgraphParts,
  titleNodes,
} from "./diagramParts";
import { exportIcon } from "./exportIcon";
import { GraphNode } from "./GraphNode";
import { Multiplicities, RelationLine, RelationMarkers } from "./RelationEdges";
import { RELATIONS } from "./relationStyles";
import { SubgraphBox } from "./SubgraphBox";
import { unionOf } from "./viewport";
import theme from "../../theme.css?raw";
import diagram from "./diagram.css?raw";
import page from "./export.css?raw";
import feedbackStyles from "./lavishFeedback.css?raw";
import feedbackScript from "./lavishFeedback.js?raw";

// Keep the editor's theme and diagram styles inside the fragment in a larger page.
const styles = `${theme.replaceAll(":root", ".reef-diagram")}
.reef-diagram {
  ${diagram}
  ${page}
}`;

// Rough width of one character of the title above a diagram.
const TITLE_CHAR_WIDTH = 10.5;

/**
 * Box of the title above a diagram, which can be wider than the diagram it is centered on
 *
 * @param {Object} title Title as titleNodes gives it
 * @returns {{x: number, y: number, width: number, height: number}}
 */
function titleBox({ position, measured, data }) {
  const width = Math.max(measured.width, data.title.length * TITLE_CHAR_WIDTH);
  return {
    x: position.x + (measured.width - width) / 2,
    y: position.y,
    width,
    height: measured.height,
  };
}

// A route can extend beyond its nodes, for example when it loops back to the same node.
function drawingBounds(graph, drawn, titles) {
  const { labels } = drawnSizes(graph);
  const area = unionOf([
    ...drawn.nodes,
    ...(drawn.subgraphs ?? []),
    ...titles.map(titleBox),
    ...drawn.edges.flatMap(({ points }) =>
      points.map((point) => ({ ...point, width: 1, height: 1 })),
    ),
    ...drawn.edges
      .filter((edge) => labels.has(edge.id))
      .map(({ id, labelPos }) => {
        const { width, height } = labels.get(id);
        return {
          x: labelPos.x - width / 2,
          y: labelPos.y - height / 2,
          width,
          height,
        };
      }),
  ]);
  if (!area) throw new Error("The diagram is empty");
  const margin = 32;
  return {
    x: area.x - margin,
    y: area.y - margin,
    width: area.width + 2 * margin,
    height: area.height + 2 * margin,
  };
}

function boxStyle({ x, y, width, height }) {
  return { position: "absolute", left: x, top: y, width, height };
}

function edgeAttributes(edge) {
  return {
    "data-reef-kind": "edge",
    "data-edge-id": edge.id,
    "data-source": edge.source,
    "data-target": edge.target,
    "data-relation": edge.relation,
    "data-label": edge.label,
  };
}

// The script is fixed. Diagram text only enters the page through escaped React attributes.
function FeedbackControls() {
  return (
    <>
      <style>{`.reef-diagram { ${feedbackStyles} }`}</style>
      <div className="reef-feedback-bar" hidden>
        <label>
          <input type="checkbox" defaultChecked /> Diagram feedback
        </label>
        <span role="status">Pick a node or arrow</span>
      </div>
      <dialog
        className="reef-feedback"
        aria-label="Diagram feedback"
        data-lavish-action=""
      >
        <div className="reef-feedback-kind" />
        <strong className="reef-feedback-name" />
        <textarea
          rows={3}
          aria-label="Feedback"
          placeholder="What should change?"
        />
        <details>
          <summary>Context for the agent</summary>
          <pre />
        </details>
        <div className="reef-feedback-actions">
          <button type="button">Cancel</button>
          <button type="button" disabled>
            Queue feedback
          </button>
        </div>
      </dialog>
      <script>{feedbackScript}</script>
    </>
  );
}

// Use the editor's components without mounting a canvas or covering the labels with handles.
function Drawing({ id, graph, drawn, feedbackSource }) {
  const titles = titleNodes(graph, drawn);
  const bounds = drawingBounds(graph, drawn, titles);
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const subgraphs = new Map(
    (graph.subgraphs ?? []).map((group) => [group.id, group]),
  );
  const edges = new Map(graph.edges.map((edge) => [edge.id, edge]));
  const groups = (drawn.subgraphs ?? [])
    .map((box) => {
      const group = subgraphs.get(box.id);
      return { box, group, depth: subgraphDepth(graph.subgraphs, group) };
    })
    .sort((a, b) => a.depth - b.depth);
  const prefix = id + "-";
  const dataFor = (node) => ({
    ...node,
    style: drawnStyle(node, graph.classDefs),
    glyph: node.icon ? exportIcon(node.icon) : undefined,
  });
  const elementId = (kind, key) =>
    prefix + kind + "-" + encodeURIComponent(key);
  return (
    <div
      className="reef-diagram"
      data-layout={drawn.engine}
      data-diagram={feedbackSource}
      id={id}
      style={{
        "--width": bounds.width + "px",
        "--ratio": bounds.width / bounds.height,
      }}
    >
      <style>{styles}</style>
      {feedbackSource && <FeedbackControls />}
      <div className="reef-frame">
        <div
          className="reef-drawing"
          style={{ width: bounds.width, height: bounds.height }}
        >
          <div
            style={{ position: "absolute", left: -bounds.x, top: -bounds.y }}
          >
            {titles.map((title) => (
              <div
                key={title.id}
                id={elementId("title", title.id)}
                data-reef-kind="title"
                data-label={title.data.title}
                style={boxStyle(titleBox(title))}
              >
                <DiagramTitle data={title.data} />
              </div>
            ))}
            {groups.map(({ group, box }) => (
              <div
                key={group.id}
                id={elementId("group", group.id)}
                data-reef-kind="subgraph"
                data-subgraph-id={group.id}
                data-label={group.label}
                style={boxStyle(box)}
              >
                <SubgraphBox
                  id={group.id}
                  data={subgraphParts(group, graph.classDefs)}
                />
              </div>
            ))}
            <RelationMarkers prefix={prefix} />
            <svg className="reef-lines" style={boxStyle(bounds)}>
              <g transform={`translate(${-bounds.x} ${-bounds.y})`}>
                {drawn.edges.map(({ id, points }) => {
                  const edge = edges.get(id);
                  const path = routePath(points, drawn.edgeCurve);
                  return (
                    <g
                      key={id}
                      className={`react-flow__edge-${edge.relation}`}
                      {...edgeAttributes(edge)}
                    >
                      {feedbackSource && (
                        <path className="reef-edge-hit" d={path} />
                      )}
                      <RelationLine
                        id={elementId("edge", id)}
                        data={relationParts(edge)}
                        style={RELATIONS[edge.relation]}
                        prefix={prefix}
                        path={path}
                      />
                    </g>
                  );
                })}
              </g>
            </svg>
            {drawn.nodes.map((box) => (
              <div
                key={box.id}
                id={elementId("node", box.id)}
                data-node-id={box.id}
                data-reef-kind="node"
                data-label={nodes.get(box.id).label}
                style={boxStyle(box)}
              >
                <GraphNode
                  id={box.id}
                  data={dataFor(nodes.get(box.id))}
                  width={box.width}
                  height={box.height}
                  showHandles={false}
                />
              </div>
            ))}
            {drawn.edges.map(({ id, points, labelPos }) => {
              const edge = edges.get(id);
              const { text, description, textColor } = relationParts(edge);
              const hasLabel = text.label || text.technology;
              if (
                !hasLabel &&
                !edge.sourceMultiplicity &&
                !edge.targetMultiplicity
              )
                return null;
              return (
                <div
                  key={id}
                  id={elementId("labels", id)}
                  {...edgeAttributes(edge)}
                >
                  <Multiplicities data={{ ...edge, points }} />
                  {hasLabel && (
                    <div
                      className="relation-edge-label"
                      title={description ?? undefined}
                      style={{
                        left: labelPos.x,
                        top: labelPos.y,
                        transform: "translate(-50%, -50%)",
                        ...(textColor && { color: textColor }),
                      }}
                    >
                      {text.label}
                      {text.technology && (
                        <span className="relation-edge-technology">
                          {text.technology}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Renders a self-contained HTML fragment with the editor's layout and styles
 *
 * @param {string} source Mermaid source on disk
 * @param {string} id Unique id of the diagram in the page
 * @param {Object} [options]
 * @param {string} [options.layout] Required layout engine, or the default for this diagram type
 * @param {string} [options.feedbackSource] Diagram path to include with Lavish feedback (if any)
 * @param {Function} [options.runProgram] Runs an external layout engine on the graph
 * @returns {Promise<string>}
 */
export async function renderDiagram(
  source,
  id,
  { layout, runProgram, feedbackSource } = {},
) {
  if (!source.trim()) throw new Error("The diagram is empty");
  const { graph, positioned, error } = await runPipeline(editSource, {
    source,
    preferredEngines: layout
      ? { plain: layout, styled: layout }
      : DEFAULT_ENGINES,
    strictLayout: !!layout,
    runProgram,
    parse: (text) => parse(text, mermaid),
  });
  if (error) throw new Error(error.message);
  if (!positioned) {
    // Read-only diagram types use Mermaid, as in the editor. Lavish treats a mermaid
    // class as a request to replace the diagram with a whiteboard.
    const { svg } = await mermaid.render(id, source, {
      config: { securityLevel: "strict", theme: "neutral" },
    });
    return `<div style="background:white;color-scheme:light;text-align:center">${svg.replace(
      /(\sclass=")([^"]*)"/g,
      (_, start, names) =>
        start +
        names
          .split(" ")
          .filter((name) => name !== "mermaid")
          .join(" ") +
        '"',
    )}</div>\n`;
  }
  return (
    renderToStaticMarkup(
      <ReactFlowProvider>
        <Drawing
          id={id}
          feedbackSource={feedbackSource}
          graph={graph}
          drawn={drawnRoutes(graph, positioned)}
        />
      </ReactFlowProvider>,
    ) + "\n"
  );
}
