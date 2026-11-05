const STOP = Symbol("stop");

/**
 * Wraps an outcome so the pipeline stops and returns it
 *
 * @param {Object} outcome Outcome the pipeline returns
 * @returns {Object}
 */
export const stop = (outcome) => ({ [STOP]: outcome });

/**
 * Runs pipeline steps in order
 *
 * Each step gets the context the step before it returned. The run ends at the first step that
 * stops.
 *
 * @param {Array<(ctx: Object) => Object | Promise<Object>>} steps Steps to run
 * @param {Object} ctx Context for the first step
 * @returns {Promise<Object>} Outcome of the step that stopped, or the context the last step returned
 */
export async function runPipeline(steps, ctx) {
  for (const step of steps) {
    const result = await step(ctx);
    if (STOP in result) return result[STOP];
    ctx = result;
  }
  return ctx;
}
