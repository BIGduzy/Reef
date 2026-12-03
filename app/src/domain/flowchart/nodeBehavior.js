const UNLIMITED = Infinity;

const RULES_BY_ROLE = {
  Start: { maxOutgoing: 1, maxIncoming: 0 },
  // The start of a state diagram's scope, which can lead to any number of states.
  Initial: { maxOutgoing: UNLIMITED, maxIncoming: 0 },
  End: { maxOutgoing: 0, maxIncoming: UNLIMITED },
};

const DEFAULT_RULES = { maxOutgoing: UNLIMITED, maxIncoming: UNLIMITED };

/**
 * Connection limits of a flowchart node role
 *
 * Roles without limits allow any number of outgoing and incoming edges.
 *
 * @param {string} role Role of the node (Start, Process, Decision or End, or Initial for the start of
 * a state diagram's scope)
 * @returns {{maxOutgoing: number, maxIncoming: number}}
 */
export function nodeBehaviorFor(role) {
  return RULES_BY_ROLE[role] ?? DEFAULT_RULES;
}
