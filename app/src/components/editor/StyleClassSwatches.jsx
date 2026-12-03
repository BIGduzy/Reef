import { assignableClasses } from "../../editing/rules/assignableClasses";

/**
 * Swatches of the classes defined in a diagram, to give a node one of them
 *
 * Picking the class the node already has removes it. The default class applies to every node, so
 * it isn't offered. Shows nothing when the diagram defines no other classes.
 *
 * @param {Object} props
 * @param {Object[]} props.classDefs Classes defined in the diagram
 * @param {string|null} props.currentClassName Class the node has (if any)
 * @param {(className: string|null) => void} props.onSetClass Called with the picked class, or null to remove it
 * @returns {JSX.Element|null}
 */
export function StyleClassSwatches({
  classDefs,
  currentClassName,
  onSetClass,
}) {
  const assignable = assignableClasses(classDefs);
  if (assignable.length === 0) return null;
  return (
    <div className="node-inspector-classes">
      {assignable.map((classDef) => (
        <button
          key={classDef.name}
          type="button"
          className={[
            "node-class-swatch",
            classDef.name === currentClassName && "node-class-swatch-active",
          ]
            .filter(Boolean)
            .join(" ")}
          style={{
            backgroundColor: classDef.style.fill,
            borderColor: classDef.style.stroke,
          }}
          title={classDef.name}
          aria-label={`Assign class ${classDef.name}`}
          onClick={() =>
            onSetClass(
              classDef.name === currentClassName ? null : classDef.name,
            )
          }
        />
      ))}
    </div>
  );
}
