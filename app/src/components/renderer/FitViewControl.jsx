import { Panel, useReactFlow } from "@xyflow/react";
import { Button } from "../ui/Button";
import { FitViewIcon } from "../ui/icons";

/**
 * Button that centers and fits the diagram into view
 *
 * Has to be rendered inside a React Flow canvas.
 *
 * @returns {JSX.Element}
 */
export function FitViewControl() {
  const { fitView } = useReactFlow();
  return (
    <Button
      icon={<FitViewIcon />}
      title="Center and fit the diagram"
      action={() => fitView({ duration: 200 })}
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
