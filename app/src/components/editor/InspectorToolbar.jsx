import {
  EdgeToolbar,
  NodeToolbar,
  useInternalNodes,
  useViewport,
  useViewportStore,
} from "@xyflow/react";
import { useLayoutEffect, useMemo, useState } from "react";
import { inspectorPlacement } from "./inspectorPlacement";

// Keeps the inspector above the edge label it can overlap. It has to be an inline style to
// override the z-index React Flow sets inline.
const Z_INDEX = 20;

/**
 * Size of an element, kept up to date while it is there
 *
 * @returns {[Object|null, (element: HTMLElement|null) => void]} Size, null until it is measured, and
 * a ref for the element
 */
function useSize() {
  const [element, setElement] = useState(null);
  const [size, setSize] = useState(null);
  useLayoutEffect(() => {
    if (!element) {
      setSize(null);
      return undefined;
    }
    const measure = () => {
      const { offsetWidth: width, offsetHeight: height } = element;
      setSize((last) =>
        last?.width === width && last?.height === height
          ? last
          : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return [size, setElement];
}

/**
 * Style that puts an inspector at its place in the view
 *
 * @param {Object|null} box Box of what it is for in diagram coordinates (if known)
 * @param {Object|null} size Size of the inspector (if known)
 * @param {boolean} [isInDiagram] Whether the inspector is an element of the diagram, which moves and
 * zooms with it, instead of one of the view
 * @returns {Object}
 */
function usePlacedStyle(box, size, isInDiagram = false) {
  const { x, y, zoom } = useViewport();
  const width = useViewportStore((state) => state.width);
  const height = useViewportStore((state) => state.height);
  if (!box || !size) return { zIndex: Z_INDEX };
  const place = inspectorPlacement(box, { x, y, zoom, width, height }, size);
  return {
    zIndex: Z_INDEX,
    transform: isInDiagram
      ? `translate(${(place.x - x) / zoom}px, ${(place.y - y) / zoom}px) scale(${1 / zoom})`
      : `translate(${place.x}px, ${place.y}px)`,
  };
}

/**
 * Panel of an inspector for a node or subgraph, next to it and inside the view
 *
 * @param {Object} props
 * @param {string|string[]} [props.nodeId] Node or subgraph it is for (if any), or the ids one can
 * have while an edit that changes its id is being applied
 * @param {boolean} props.isVisible Whether the inspector is shown
 * @param {string} [props.className] Extra class name (if any)
 * @param {JSX.Element} props.children What the inspector shows
 * @returns {JSX.Element}
 */
export function NodeInspectorToolbar({
  nodeId,
  isVisible,
  className = "",
  children,
}) {
  const ids = useMemo(() => [nodeId].flat().filter(Boolean), [nodeId]);
  const [node] = useInternalNodes(ids).filter(Boolean);
  const [size, ref] = useSize();
  const box = node && {
    ...node.internals.positionAbsolute,
    width: node.measured?.width ?? 0,
    height: node.measured?.height ?? 0,
  };
  const style = usePlacedStyle(box ?? null, size);
  return (
    <NodeToolbar
      ref={ref}
      nodeId={nodeId}
      isVisible={isVisible}
      style={style}
      className={`node-inspector nodrag nopan ${className}`.trim()}
    >
      {children}
    </NodeToolbar>
  );
}

/**
 * Panel of an inspector for a relation, next to its label and inside the view
 *
 * @param {Object} props
 * @param {string} props.edgeId Relation it is for
 * @param {number} [props.x] Horizontal middle of the relation's label, in diagram coordinates
 * @param {number} [props.y] Vertical middle of the relation's label, in diagram coordinates
 * @param {number} [props.labelHeight] Height of the relation's label
 * @param {boolean} props.isVisible Whether the inspector is shown
 * @param {string} [props.className] Extra class name (if any)
 * @param {JSX.Element} props.children What the inspector shows
 * @returns {JSX.Element}
 */
export function EdgeInspectorToolbar({
  edgeId,
  x,
  y,
  labelHeight = 0,
  isVisible,
  className = "",
  children,
}) {
  const [size, ref] = useSize();
  const top = y - labelHeight / 2;
  const box =
    x === undefined ? null : { x, y: top, width: 0, height: labelHeight };
  const style = usePlacedStyle(box, size, true);
  return (
    <EdgeToolbar
      ref={ref}
      edgeId={edgeId}
      x={x}
      y={top}
      alignY="bottom"
      isVisible={isVisible}
      style={style}
      className={`edge-inspector nodrag nopan ${className}`.trim()}
    >
      {children}
    </EdgeToolbar>
  );
}
