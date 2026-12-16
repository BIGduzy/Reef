import { Panel, useOptionsStore, useReactFlow } from "@xyflow/react";
import { fitViews } from "./viewport";
import { useViewportSync } from "./viewportSync";
import { Button } from "../ui/Button";
import { FitViewIcon } from "../ui/icons";

/**
 * Button that centers and fits the diagram into view, clear of the panels over it
 *
 * Fits the views that share the camera together. Has to be rendered inside a React Flow canvas.
 *
 * @returns {JSX.Element}
 */
export function FitViewControl() {
  const instance = useReactFlow();
  const element = useOptionsStore((state) => state.domNode);
  const sync = useViewportSync();
  return (
    <Button
      icon={<FitViewIcon />}
      title="Center and fit the diagram"
      action={() =>
        sync
          ? sync.fitAll({ duration: 200 })
          : fitViews([{ instance, element }], { duration: 200 })
      }
    />
  );
}

/**
 * Fit view button in a panel of its own, in the bottom left corner
 *
 * @returns {JSX.Element}
 */
export function FitViewPanel() {
  return (
    <Panel position="bottom-left">
      <FitViewControl />
    </Panel>
  );
}
