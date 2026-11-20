import { useReactFlow } from "@xyflow/react";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
} from "react";

// Graph views that share one camera (if any).
const ViewportSyncContext = createContext(null);

/**
 * Makes every graph view inside it share one camera
 *
 * The views are fitted to the area all their diagrams cover together when they start and whenever
 * the element around them changes size. When one view pans or zooms, the others move to the same
 * viewport.
 *
 * @param {Object} props
 * @param {string} props.className Class name of the element around the views
 * @param {JSX.Element} props.children Views that share the camera
 * @returns {JSX.Element}
 */
export function ViewportSync({ className, children }) {
  const rootRef = useRef(null);
  const channel = useMemo(() => {
    const listeners = new Set();
    // React Flow instance of each view that has started.
    const views = new Map();
    // Fits every started view to the area all their diagrams cover together, so the shared camera
    // shows each diagram whole.
    const fitAll = () => {
      const boxes = [...views.values()]
        .map((view) => view.getNodesBounds(view.getNodes()))
        .filter((box) => box.width > 0 || box.height > 0);
      if (boxes.length === 0) return;
      const left = Math.min(...boxes.map((b) => b.x));
      const top = Math.min(...boxes.map((b) => b.y));
      const right = Math.max(...boxes.map((b) => b.x + b.width));
      const bottom = Math.max(...boxes.map((b) => b.y + b.height));
      const area = {
        x: left,
        y: top,
        width: right - left,
        height: bottom - top,
      };
      views.forEach((view) => view.fitBounds(area, { padding: 0.15 }));
    };
    return {
      publish: (from, viewport) =>
        listeners.forEach((listener) => listener(from, viewport)),
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      fitAll,
      join: (viewId, instance) => {
        views.set(viewId, instance);
        fitAll();
      },
      leave: (viewId) => views.delete(viewId),
    };
  }, []);
  useEffect(() => {
    // React Flow measures its own size on a resize too, so the views are fitted a frame later,
    // once they know their new size.
    let frame = null;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => channel.fitAll());
    });
    observer.observe(rootRef.current);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [channel]);

  return (
    <ViewportSyncContext.Provider value={channel}>
      <div className={className} ref={rootRef}>
        {children}
      </div>
    </ViewportSyncContext.Provider>
  );
}

/**
 * Camera shared with other graph views (if any)
 *
 * @returns {{publish: Function, subscribe: Function, fitAll: Function, join: Function, leave: Function}|null}
 */
export function useViewportSync() {
  return useContext(ViewportSyncContext);
}

/**
 * Moves a view to the viewport the other views that share its camera move to
 *
 * Goes inside the view's React Flow.
 *
 * @param {Object} props
 * @param {string} props.viewId Id of this view, so its own moves are skipped
 * @returns {null}
 */
export function CameraFollower({ viewId }) {
  const sync = useViewportSync();
  const { getViewport, setViewport } = useReactFlow();
  useEffect(() => {
    if (!sync) return undefined;
    return sync.subscribe((from, viewport) => {
      if (from === viewId) return;
      const own = getViewport();
      const isSame =
        Math.abs(own.x - viewport.x) < 0.5 &&
        Math.abs(own.y - viewport.y) < 0.5 &&
        Math.abs(own.zoom - viewport.zoom) < 0.001;
      if (!isSame) setViewport(viewport);
    });
  }, [sync, viewId, getViewport, setViewport]);
  return null;
}

/**
 * Camera of a React Flow view, shared with the other views inside ViewportSync (if any)
 *
 * A view on its own fits itself to its content. A view that shares its camera is fitted together
 * with the others, and tells them when it moves. Render CameraFollower with the view id inside the
 * React Flow, so the view follows the others too.
 *
 * @returns {{viewId: string, flowProps: Object}} Id of the view, and the props for its React Flow
 */
export function useSharedCamera() {
  const sync = useViewportSync();
  const viewId = useId();
  useEffect(() => () => sync?.leave(viewId), [sync, viewId]);
  const flowProps = useMemo(
    () =>
      sync
        ? {
            fitView: false,
            onInit: (instance) => sync.join(viewId, instance),
            onMove: (_, viewport) => sync.publish(viewId, viewport),
          }
        : { fitView: true },
    [sync, viewId],
  );
  return { viewId, flowProps };
}
