// A border is its fill darkened by this factor.
const BORDER_DARKEN_FACTOR = 0.6;

/**
 * Darkens a hex color such as #dbe9ff by multiplying each channel by a factor
 *
 * @param {string} hex Color to darken
 * @param {number} [factor] Factor to multiply each channel by
 * @returns {string} The darkened hex color
 */
export function darkenHex(hex, factor = BORDER_DARKEN_FACTOR) {
  const channel = (i) =>
    Math.round(parseInt(hex.slice(i, i + 2), 16) * factor)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}
