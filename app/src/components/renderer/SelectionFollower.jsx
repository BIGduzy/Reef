import { useReactFlow, useViewportStore } from "@xyflow/react";
import { useEffect, useRef } from "react";

// Room kept between the selection and the edge of the view, in screen pixels. It is less than a fit
// leaves, so selecting something near the edge of a fitted diagram doesn't move it from under the
// pointer.
const MARGIN = 16;

/**
 * Pans the view to a newly selected node or relation when it isn't fully in view
 *
 * Keeps the zoom, and only moves when the selection is (partly) off screen. A selection without a
 * box yet, such as a node that was just added, is followed once its box is there. Goes inside the
 * view's React Flow.
 *
 * @param {Object} props
 * @param {{x: number, y: number, width: number, height: number}|null} props.box Box of the
 * selection in diagram coordinates, which can have no size, such as a relation's label point
 * @param {string|null} props.selectionKey Key that changes when another node or relation is selected
 * @returns {null}
 */
export function SelectionFollower({ box, selectionKey }) {
  const { getViewport, setCenter } = useReactFlow();
  const width = useViewportStore((state) => state.width);
  const height = useViewportStore((state) => state.height);
  // Selection the view last followed, so it follows each selection once, not every change of its box.
  const followed = useRef(null);

  useEffect(() => {
    if (followed.current === selectionKey) return;
    if (!selectionKey) {
      followed.current = null;
      return;
    }
    if (!box || !width || !height) return;
    followed.current = selectionKey;
    const { x, y, zoom } = getViewport();
    const left = box.x * zoom + x;
    const top = box.y * zoom + y;
    const right = left + box.width * zoom;
    const bottom = top + box.height * zoom;
    const isInView =
      left >= MARGIN &&
      top >= MARGIN &&
      right <= width - MARGIN &&
      bottom <= height - MARGIN;
    if (isInView) return;
    setCenter(box.x + box.width / 2, box.y + box.height / 2, {
      zoom,
      duration: 200,
    });
  }, [selectionKey, box, width, height, getViewport, setCenter]);
  return null;
}
