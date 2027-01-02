import { ExternalLink } from "../ui/ExternalLink";
import { openSource } from "../../pipeline/openSource";
import { useDiagramStore } from "../../stores/diagramStore";
import { C4_RELATION } from "../../domain/c4";
import { BothEndsIcon, FlipIcon, HideIcon, TrashIcon } from "../ui/icons";
import { InspectorTextField } from "./InspectorTextField";
import { EdgeInspectorToolbar, NodeInspectorToolbar } from "./InspectorToolbar";

/**
 * Choose a kind without pushing the action buttons out of the viewport
 *
 * @param {Object} props
 * @param {string[]} props.kinds Kinds the model defines
 * @param {string|null} props.current Kind it has (if any)
 * @param {(kind: string) => void} props.onPick Called with a kind other than the current one
 * @returns {JSX.Element|null}
 */
function KindPicker({ kinds, current, onPick }) {
  if (kinds.length === 0) return null;
  return (
    <select
      aria-label="Kind"
      className="model-kind"
      value={current ?? ""}
      onChange={(event) => onPick(event.target.value || null)}
    >
      {!kinds.includes(current) && (
        <option value={current ?? ""}>{current ?? "Choose a kind"}</option>
      )}
      {kinds.map((kind) => (
        <option key={kind} value={kind}>
          {kind}
        </option>
      ))}
    </select>
  );
}

/**
 * Fields for the technology and description of an item of a model, and where it is written
 *
 * @param {Object} props
 * @param {string} props.item Kind of item, node, subgraph or edge
 * @param {Object} props.of Item of the graph
 * @param {string} props.itemKey Key that stays the same when the item's id changes
 * @param {(command: Object) => void} props.apply Applies an edit command to the diagram
 * @returns {JSX.Element}
 */
function ModelFields({ item, of, itemKey, apply }) {
  const tab = useDiagramStore((s) => s.activeTab);
  const canOpen = useDiagramStore(
    (s) => s.diagrams[tab]?.document?.can?.sourceFiles,
  );
  const setText = (field) => (value) =>
    apply({ kind: "setC4Text", item, id: of.id, field, value });
  return (
    <>
      {!of.readOnly && (
        <div className="node-inspector-row inspector-text-fields">
          {item === "edge" && (
            <InspectorTextField
              key={of.label ?? ""}
              label="Purpose"
              value={of.label}
              onSet={(label) =>
                apply({ kind: "setEdgeLabel", edge: of.id, label })
              }
            />
          )}
          {["technology", "description"].map((field) => (
            <InspectorTextField
              key={`${field}:${itemKey}:${of[field] ?? ""}`}
              label={field === "technology" ? "Technology" : "Description"}
              value={of[field]}
              placeholder="none"
              multiline
              onSet={setText(field)}
            />
          ))}
        </div>
      )}
      <ExternalLink link={of.primaryLink} />
      {of.origin && (
        <p className="inspector-hint inspector-origin">
          {canOpen ? (
            <button
              type="button"
              className="source-link"
              title="Open source"
              onClick={() => openSource(tab, of.origin)}
            >
              {of.origin.file}:{of.origin.line}
            </button>
          ) : (
            `${of.origin.file}:${of.origin.line}`
          )}
          {of.readOnly && " · " + of.readOnly}
          {window.lavish?.queuePrompt && (
            <button
              type="button"
              data-lavish-action=""
              onClick={(event) => {
                const message = window.prompt("Feedback for this item");
                if (message?.trim())
                  window.lavish.queuePrompt(message, {
                    element: event.currentTarget,
                    tag: "reef-" + item,
                    text: of.label ?? of.id,
                    target: {
                      type: "reef",
                      kind: item,
                      id: of.id,
                      view: of.view,
                      ...of.origin,
                    },
                    queueKey: "",
                  });
              }}
            >
              Comment in Lavish
            </button>
          )}
        </p>
      )}
    </>
  );
}

const DELETE_TITLE = "Delete from the model in every view";

/**
 * Inspector for an element in a view of a model
 *
 * Shows the kinds the model defines, a button that takes the element out of this view, one that deletes
 * it from the model, fields for its technology and description, and the place it is written.
 *
 * @param {Object} props Props of an inspector of a node, see GraphView
 * @returns {JSX.Element}
 */
export function ModelInspector({
  nodeId,
  toolbarIds = nodeId,
  itemKey = nodeId,
  isVisible,
  node,
  graph,
  apply,
  onSetType,
  onRemove,
  onDelete,
}) {
  return (
    <NodeInspectorToolbar nodeId={toolbarIds} isVisible={isVisible}>
      <div className="node-inspector-row">
        <KindPicker
          kinds={
            node?.readOnly
              ? []
              : graph.kinds.filter((k) => !k.isParent).map((k) => k.kind)
          }
          current={node?.kindName ?? null}
          onPick={onSetType}
        />
        {graph.can.hide && (
          <button
            type="button"
            className="inspector-action"
            onClick={onRemove}
            aria-label="Hide in this view"
            title="Hide in this view (Delete)"
          >
            <HideIcon />
          </button>
        )}
        <button
          type="button"
          className="inspector-delete"
          disabled={node?.readOnly != null}
          onClick={() => {
            if (
              window.confirm(
                "Delete this element and its references from the model in every view?",
              )
            )
              onDelete();
          }}
          aria-label={DELETE_TITLE}
          title={DELETE_TITLE}
        >
          <TrashIcon />
        </button>
      </div>
      {node && (
        <ModelFields item="node" of={node} itemKey={itemKey} apply={apply} />
      )}
    </NodeInspectorToolbar>
  );
}

/**
 * Inspector for an element of a model that has others in it
 *
 * @param {Object} props Props of an inspector of a subgraph, see GraphView
 * @returns {JSX.Element}
 */
export function ModelBoundaryInspector({
  subgraphId,
  toolbarIds = subgraphId,
  itemKey = subgraphId,
  subgraph,
  apply,
  onRemoved,
}) {
  return (
    <NodeInspectorToolbar nodeId={toolbarIds} isVisible={!!subgraph}>
      <div className="node-inspector-row">
        <span className="inspector-hint">{subgraph?.kindName}</span>
        <button
          type="button"
          className="inspector-delete"
          disabled={subgraph?.readOnly != null}
          onClick={() => {
            if (
              !window.confirm(
                "Delete this boundary, everything in it and all their references from the model?",
              )
            )
              return;
            apply({ kind: "deleteSubgraph", subgraph: subgraphId });
            onRemoved();
          }}
          aria-label={`${DELETE_TITLE}, with everything in it`}
          title={`${DELETE_TITLE}, with everything in it`}
        >
          <TrashIcon />
        </button>
      </div>
      {subgraph && (
        <ModelFields
          item="subgraph"
          of={subgraph}
          itemKey={itemKey}
          apply={apply}
        />
      )}
    </NodeInspectorToolbar>
  );
}

/**
 * Inspector for a relation of a model
 *
 * @param {Object} props Props of an inspector of an edge, see GraphView
 * @returns {JSX.Element}
 */
export function ModelRelationInspector({
  edgeId,
  x,
  y,
  labelHeight,
  edge,
  graph,
  isVisible,
  apply,
  onDelete,
}) {
  const isTwoWay = !!edge?.sourceRelation;
  return (
    <EdgeInspectorToolbar
      edgeId={edgeId}
      x={x}
      y={y}
      labelHeight={labelHeight}
      isVisible={isVisible}
    >
      {!edge?.readOnly && (
        <div className="node-inspector-row">
          <KindPicker
            kinds={graph.relationKinds}
            current={edge?.kindName ?? null}
            onPick={(relationKind) =>
              apply({ kind: "setEdgeKind", edge: edgeId, relationKind })
            }
          />
          <button
            type="button"
            className={`inspector-action${isTwoWay ? " is-active" : ""}`}
            onClick={() =>
              apply({
                kind: "setEdgeSourceRelation",
                edge: edgeId,
                relation: isTwoWay ? null : C4_RELATION,
              })
            }
            aria-pressed={isTwoWay}
            aria-label="Both ways"
            title={isTwoWay ? "One way (1)" : "Both ways (2)"}
          >
            <BothEndsIcon />
          </button>
          <button
            type="button"
            className="inspector-action"
            onClick={() => apply({ kind: "flipEdge", edge: edgeId })}
            aria-label="Swap the ends"
            title="Swap the ends"
          >
            <FlipIcon />
          </button>
          <button
            type="button"
            className="inspector-delete"
            onClick={onDelete}
            aria-label={DELETE_TITLE}
            title={DELETE_TITLE}
          >
            <TrashIcon />
          </button>
        </div>
      )}
      {edge && (
        <ModelFields item="edge" of={edge} itemKey={edgeId} apply={apply} />
      )}
    </EdgeInspectorToolbar>
  );
}
