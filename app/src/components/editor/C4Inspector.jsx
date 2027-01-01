import {
  c4Colors,
  C4_NODE_TYPES,
  C4_STORES,
  PICKABLE_C4_TYPES,
  takesTechnology,
} from "../../domain/c4";
import {
  DatabaseIcon,
  ExternalIcon,
  GroupIcon,
  QueueIcon,
  TrashIcon,
} from "../ui/icons";
import { C4ColorPicker } from "./C4ColorPicker";
import { InspectorTextField } from "./InspectorTextField";
import { darkenHex } from "../../editing/darkenHex";
import { NodeInspectorToolbar } from "./InspectorToolbar";

// How much darker than its fill the border of an element is drawn, as in index.css.
const C4_BORDER_DARKNESS = 0.8;

const STORE_ICONS = { db: DatabaseIcon, queue: QueueIcon };

/**
 * Inspector for an element of a C4 diagram
 *
 * Shows the types to pick from with the current one highlighted, buttons that make it a database, a
 * queue or external, one for its colors, one that puts it in a new boundary and a delete button.
 * Below them are fields for its technology, when it is a container or a component, and its
 * description.
 *
 * @param {Object} props
 * @param {string} props.nodeId Node to inspect
 * @param {string[]} [props.toolbarIds] Ids the node can have while an edit that changes its id is
 * being applied
 * @param {string} [props.itemKey] Key of the node that stays the same when its id changes
 * @param {boolean} props.isVisible Whether the inspector is shown
 * @param {Object|null} props.node Node to inspect (if any)
 * @param {(command: Object) => void} props.apply Applies an edit command to the diagram
 * @param {(type: string) => void} props.onSetType Called with the picked type
 * @param {() => void} props.onGroup Called when the user puts the element in a new boundary
 * @param {() => void} props.onDelete Called when the user deletes the element
 * @returns {JSX.Element}
 */
export function C4Inspector({
  nodeId,
  toolbarIds = nodeId,
  itemKey = nodeId,
  isVisible,
  node,
  apply,
  onSetType,
  onGroup,
  onDelete,
}) {
  const setText = (field) => (value) =>
    apply({ kind: "setC4Text", item: "node", id: nodeId, field, value });
  const drawn = node && { ...c4Colors(node), ...node.style };
  const colors = node && {
    ...drawn,
    stroke: drawn.stroke ?? darkenHex(drawn.fill, C4_BORDER_DARKNESS),
  };
  return (
    <NodeInspectorToolbar nodeId={toolbarIds} isVisible={isVisible}>
      <div className="node-inspector-row">
        <div className="class-inspector-stereotypes">
          {PICKABLE_C4_TYPES.map((type, index) => (
            <button
              key={type}
              type="button"
              className={type === node?.type ? "is-active" : ""}
              title={`${type} (${index + 1})`}
              onClick={() => type !== node.type && onSetType(type)}
            >
              {type}
            </button>
          ))}
        </div>
        {node?.type !== C4_NODE_TYPES.Person &&
          C4_STORES.map(({ store, name }) => {
            const Icon = STORE_ICONS[store];
            const isStore = node?.store === store;
            return (
              <button
                key={store}
                type="button"
                className={`inspector-action${isStore ? " is-active" : ""}`}
                onClick={() =>
                  apply({
                    kind: "setC4Store",
                    node: nodeId,
                    store: isStore ? null : store,
                  })
                }
                aria-pressed={isStore}
                aria-label={name}
                title={name}
              >
                <Icon />
              </button>
            );
          })}
        <button
          type="button"
          className={`inspector-action${node?.external ? " is-active" : ""}`}
          onClick={() =>
            apply({
              kind: "setC4External",
              node: nodeId,
              external: !node.external,
            })
          }
          aria-pressed={!!node?.external}
          aria-label="External"
          title="External"
        >
          <ExternalIcon />
        </button>
        {node && (
          <C4ColorPicker
            key={itemKey}
            fields={[
              { key: "fill", name: "Fill", drawn: colors.fill },
              { key: "stroke", name: "Border", drawn: colors.stroke },
              { key: "color", name: "Text", drawn: colors.color },
            ]}
            ownStyle={node.ownStyle ?? null}
            onSet={(set) =>
              apply({ kind: "setC4Colors", item: "node", id: nodeId, ...set })
            }
            onReset={() =>
              apply({
                kind: "setC4Colors",
                item: "node",
                id: nodeId,
                fill: null,
              })
            }
          />
        )}
        <button
          type="button"
          className="inspector-action"
          onClick={onGroup}
          aria-label="Put in a new boundary"
          title="Put in a new boundary (G)"
        >
          <GroupIcon />
        </button>
        <button
          type="button"
          className="inspector-delete"
          onClick={onDelete}
          aria-label="Delete element"
          title="Delete element"
        >
          <TrashIcon />
        </button>
      </div>
      {node && (
        <div className="node-inspector-row inspector-text-fields">
          {takesTechnology(node.type) && (
            <InspectorTextField
              key={`technology:${itemKey}:${node.technology ?? ""}`}
              label="Technology"
              value={node.technology}
              placeholder="none"
              multiline
              onSet={setText("technology")}
            />
          )}
          <InspectorTextField
            key={`description:${itemKey}:${node.description ?? ""}`}
            label="Description"
            value={node.description}
            placeholder="none"
            multiline
            onSet={setText("description")}
          />
        </div>
      )}
    </NodeInspectorToolbar>
  );
}
