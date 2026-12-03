/**
 * Classes a node can be given, which leaves out the default class
 *
 * The default class applies to every node without another class, so giving it to a node does
 * nothing.
 *
 * @param {Object[]} classDefs Classes defined in the diagram
 * @returns {Object[]}
 */
export function assignableClasses(classDefs) {
  return classDefs.filter((classDef) => classDef.name !== "default");
}
