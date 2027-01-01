import {
  C4_BOUNDARIES,
  isDeploymentNode,
  PICKABLE_C4_BOUNDARIES,
  takesBoundaryType,
} from "../../domain/c4";
import { C4ColorPicker } from "./C4ColorPicker";
import { InspectorTextField } from "./InspectorTextField";
import { SubgraphInspector } from "./SubgraphInspector";

// Colors of a boundary, with the ones it is drawn with in index.css.
const COLOR_FIELDS = [
  { key: "fill", name: "Fill", drawn: "--surface" },
  { key: "stroke", name: "Border", drawn: "--boundary-line" },
  { key: "color", name: "Text", drawn: "--ink-soft" },
];

/**
 * Inspector for a boundary or deployment node of a C4 diagram
 *
 * Shows what every subgraph has, and below it the kinds of boundary to pick from with the current
 * one highlighted, a button for its colors, and fields for its type or technology, when it has one,
 * and its description.
 *
 * @param {Object} props Props of SubgraphInspector
 * @param {string} [props.subgraphId] Boundary to inspect (if any)
 * @param {string} [props.itemKey] Key of the boundary that stays the same when its id changes
 * @param {Object|null} props.subgraph Boundary to inspect (if any)
 * @param {(command: Object) => void} props.apply Applies an edit command to the diagram
 * @returns {JSX.Element}
 */
export function C4BoundaryInspector(props) {
  const { subgraphId, itemKey = subgraphId, subgraph, apply } = props;
  const boundary = subgraph?.boundary;
  const isNode = isDeploymentNode(boundary);
  const isCurrent = (kind) =>
    kind === boundary || (isNode && isDeploymentNode(kind));
  const setText = (field) => (value) =>
    apply({
      kind: "setC4Text",
      item: "subgraph",
      id: subgraphId,
      field,
      value,
    });
  return (
    <SubgraphInspector {...props}>
      {subgraph && (
        <>
          <div className="node-inspector-row">
            <div className="class-inspector-stereotypes">
              {PICKABLE_C4_BOUNDARIES.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className={isCurrent(kind) ? "is-active" : ""}
                  title={kind.replaceAll("_", " ")}
                  onClick={() =>
                    !isCurrent(kind) &&
                    apply({
                      kind: "setC4BoundaryKind",
                      subgraph: subgraphId,
                      boundary: kind,
                    })
                  }
                >
                  {C4_BOUNDARIES[kind].name}
                </button>
              ))}
            </div>
            <C4ColorPicker
              key={itemKey}
              fields={COLOR_FIELDS}
              ownStyle={subgraph.ownStyle ?? null}
              onSet={(set) =>
                apply({
                  kind: "setC4Colors",
                  item: "subgraph",
                  id: subgraphId,
                  ...set,
                })
              }
              onReset={() =>
                apply({
                  kind: "setC4Colors",
                  item: "subgraph",
                  id: subgraphId,
                  fill: null,
                })
              }
            />
          </div>
          <div className="node-inspector-row inspector-text-fields">
            {takesBoundaryType(boundary) && (
              <InspectorTextField
                key={`technology:${itemKey}:${subgraph.technology ?? ""}`}
                label={isNode ? "Technology" : "Type"}
                value={subgraph.technology}
                placeholder="none"
                multiline
                onSet={setText("technology")}
              />
            )}
            <InspectorTextField
              key={`description:${itemKey}:${subgraph.description ?? ""}`}
              label="Description"
              value={subgraph.description}
              placeholder="none"
              multiline
              onSet={setText("description")}
            />
          </div>
        </>
      )}
    </SubgraphInspector>
  );
}
