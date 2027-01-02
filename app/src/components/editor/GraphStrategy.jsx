import { useMemo } from "react";
import { selectView } from "../../pipeline/review";
import { Renderer } from "../renderer/Renderer";
import { applyGraphEdit } from "../../pipeline/applyGraphEdit";
import { layoutEngineFor } from "../../domain/layout";
import { subgraphChanges } from "../../editing/rules/nodeMoves";
import { layoutNewSteps, layoutNodeMoves } from "../../pipeline/nodeMove";
import {
  diagramEditing,
  withDefaultRelation,
} from "../../editing/diagramEditing";
import { C4BoundaryInspector } from "./C4BoundaryInspector";
import { C4Inspector } from "./C4Inspector";
import { C4RelationInspector } from "./C4RelationInspector";
import { useConfigStore } from "../../stores/configStore";
import { ClassInspector } from "./ClassInspector";
import { ClassRelationInspector } from "./ClassRelationInspector";
import { EdgeInspector } from "./EdgeInspector";
import { MindmapInspector } from "./MindmapInspector";
import {
  ModelBoundaryInspector,
  ModelInspector,
  ModelRelationInspector,
} from "./ModelInspector";
import { NodeInspector } from "./NodeInspector";
import { StateInspector } from "./StateInspector";
import { SubgraphInspector } from "./SubgraphInspector";
import { TransitionInspector } from "./TransitionInspector";

const inspectorsByType = {
  Flowchart: { NodeInspector, EdgeInspector, SubgraphInspector },
  Class: {
    NodeInspector: ClassInspector,
    EdgeInspector: ClassRelationInspector,
  },
  Mindmap: { NodeInspector: MindmapInspector, EdgeInspector: NoInspector },
  "State diagram": {
    NodeInspector: StateInspector,
    EdgeInspector: TransitionInspector,
    SubgraphInspector,
  },
  Model: {
    NodeInspector: ModelInspector,
    EdgeInspector: ModelRelationInspector,
    SubgraphInspector: ModelBoundaryInspector,
  },
  C4: {
    NodeInspector: C4Inspector,
    EdgeInspector: C4RelationInspector,
    SubgraphInspector: C4BoundaryInspector,
  },
};

/**
 * Inspector of something that has nothing to inspect
 *
 * @returns {null}
 */
function NoInspector() {
  return null;
}

/**
 * Render strategy for the diagram types drawn as a graph, which are flowcharts, class diagrams,
 * mindmaps, state diagrams and C4 diagrams
 *
 * Renders a diagram's positional model and the editor features
 *
 * @param {Object} props
 * @param {Object} props.diagram Diagram to show
 * @param {string} props.tabName Tab the diagram is open in
 * @returns {JSX.Element}
 */
export function GraphStrategy({ diagram, tabName }) {
  const layoutEngines = useConfigStore((state) => state.layoutEngines);
  const previewsMoves =
    layoutEngineFor(diagram.graph, layoutEngines)?.previewsMoves ?? false;
  // Editor features for this diagram type, which apply edits and show the node and edge
  // inspectors. Diagram types without inspectors get no editor features and are shown read-only.
  const editing = useMemo(() => {
    const inspectors = inspectorsByType[diagram.type];
    const rules = diagramEditing(diagram.type);
    if (!inspectors || !rules) return undefined;
    const views = new Map(diagram.views?.map((v) => [v.id, v.title]));
    return {
      viewLink: (id) =>
        views.has(id) && id !== diagram.view
          ? { title: views.get(id), open: () => selectView(tabName, id) }
          : null,
      // A new relation without a relation of its own gets the diagram type's.
      apply: (command) =>
        applyGraphEdit(tabName, withDefaultRelation(rules, command)),
      rules,
      ...(rules.fixedParents
        ? {}
        : previewsMoves
          ? {
              // Lays out every place a dragged node can move to.
              layoutMoves: (graph, positioned, nodeId) =>
                layoutNodeMoves({
                  type: diagram.type,
                  graph,
                  positioned,
                  nodeId,
                }),
              // Lays out every place a new node can go.
              layoutNewSteps: (graph, step) =>
                layoutNewSteps({ type: diagram.type, graph, step }),
            }
          : { subgraphChanges }),
      ...inspectors,
    };
  }, [diagram.type, diagram.views, diagram.view, tabName, previewsMoves]);

  return (
    <Renderer
      graph={diagram.graph}
      positioned={diagram.positioned}
      editing={editing}
    />
  );
}
