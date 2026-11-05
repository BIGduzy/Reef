import { useStoreApi } from "@xyflow/react";
import { XYHandle } from "@xyflow/system";

/**
 * Drag of one end of an existing relation
 *
 * Uses the same drag, validity check and connection line as React Flow's own reconnect. React
 * Flow's reconnect anchors all sit on the node's handle, so the anchors of relations into the same
 * node stack and a press always picks the same one. The other end stays fixed and the drag is
 * drawn from it.
 *
 * @param {Object} options
 * @param {string} options.edgeId Edge whose end is dragged
 * @param {string} options.source Source node of the edge
 * @param {string} options.target Target node of the edge
 * @param {(edgeId: string) => void} options.onStart Called when the drag starts
 * @param {() => void} options.onEnd Called when the drag ends
 * @param {(edgeId: string, source: string, target: string) => void} options.onReconnect Called
 *   with the new source and target when the end is dropped on a valid node
 * @returns {(end: string) => (event: Object) => void} Takes the end to drag, source or target,
 *   and returns the mousedown handler for it
 */
export function useReconnectDrag({
  edgeId,
  source,
  target,
  onStart,
  onEnd,
  onReconnect,
}) {
  const store = useStoreApi();

  return (end) => (event) => {
    if (event.button !== 0) return;
    const fixed =
      end === "target"
        ? { nodeId: source, type: "source" }
        : { nodeId: target, type: "target" };
    const state = store.getState();

    XYHandle.onPointerDown(event.nativeEvent, {
      autoPanOnConnect: state.autoPanOnConnect,
      autoPanSpeed: state.autoPanSpeed,
      connectionMode: state.connectionMode,
      connectionRadius: state.connectionRadius,
      domNode: state.domNode,
      nodeLookup: state.nodeLookup,
      lib: state.lib,
      flowId: state.rfId,
      handleId: null,
      nodeId: fixed.nodeId,
      isTarget: fixed.type === "target",
      edgeUpdaterType: fixed.type,
      handleDomNode: event.currentTarget,
      dragThreshold: state.connectionDragThreshold,
      cancelConnection: state.cancelConnection,
      panBy: state.panBy,
      updateConnection: state.updateConnection,
      getTransform: () => store.getState().transform,
      getFromHandle: () => store.getState().connection.fromHandle,
      isValidConnection: (connection) =>
        store.getState().isValidConnection?.(connection) ?? true,
      onConnectStart: (startEvent, params) => {
        onStart(edgeId);
        store.getState().onConnectStart?.(startEvent, params);
      },
      onConnect: (connection) =>
        onReconnect(edgeId, connection.source, connection.target),
      onConnectEnd: (...args) => store.getState().onConnectEnd?.(...args),
      onReconnectEnd: () => onEnd(),
    });
  };
}
