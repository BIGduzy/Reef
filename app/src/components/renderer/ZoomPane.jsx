import { ReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useMemo } from "react";
import { MIN_ZOOM } from "./viewport";
import { FitViewPanel } from "./FitViewControl";
import { CameraFollower, useSharedCamera } from "./viewportSync";

const DEFAULT_SIZE = { width: 800, height: 600 };

/**
 * Size of an SVG from its viewBox, or a default size if it has none
 *
 * @param {string} svgMarkup SVG markup
 * @returns {{width: number, height: number}}
 */
function readSvgSize(svgMarkup) {
  const viewBox = svgMarkup.match(
    /viewBox="[\d.-]+ [\d.-]+ ([\d.]+) ([\d.]+)"/,
  );
  if (!viewBox) return DEFAULT_SIZE;
  return { width: Number(viewBox[1]), height: Number(viewBox[2]) };
}

/**
 * React Flow node that shows pre-rendered markup
 *
 * @param {Object} props
 * @param {Object} props.data Node data with the markup in data.html
 * @returns {JSX.Element}
 */
function ContentNode({ data }) {
  return (
    <div
      className="zoom-pane-content"
      dangerouslySetInnerHTML={{ __html: data.html }}
    />
  );
}

const nodeTypes = { content: ContentNode };

/**
 * View of pre-rendered SVG markup that can be panned and zoomed
 *
 * Shares its camera with the other views of a review (if any).
 *
 * @param {Object} props
 * @param {string} props.html SVG markup to show
 * @returns {JSX.Element}
 */
export function ZoomPane({ html }) {
  const camera = useSharedCamera();
  const nodes = useMemo(() => {
    const { width, height } = readSvgSize(html);
    return [
      {
        id: "content",
        type: "content",
        position: { x: 0, y: 0 },
        data: { html },
        style: { width, height },
      },
    ];
  }, [html]);

  return (
    <ReactFlow
      nodes={nodes}
      nodeTypes={nodeTypes}
      {...camera.flowProps}
      minZoom={MIN_ZOOM}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      proOptions={{ hideAttribution: true }}
    >
      <CameraFollower viewId={camera.viewId} />
      <FitViewPanel />
    </ReactFlow>
  );
}
