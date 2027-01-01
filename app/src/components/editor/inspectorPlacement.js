// Room between an inspector and what it is for, and between it and the edge of the view, in screen
// pixels.
const GAP = 10;
const MARGIN = 8;

/**
 * Number kept between two others, the lowest one when there is no room between them
 *
 * @param {number} value Number
 * @param {number} lowest Lowest it can be
 * @param {number} highest Highest it can be
 * @returns {number}
 */
const between = (value, lowest, highest) =>
  Math.max(lowest, Math.min(value, highest));

/**
 * Place of an inspector, above what it is for and inside the view
 *
 * It goes below when there is no room above it and there is below, and otherwise against the edge of
 * the view. It moves sideways as far as it needs to. When what it is for is out of view, the
 * inspector stays with it.
 *
 * @param {{x: number, y: number, width: number, height: number}} box Box of what it is for, in
 * diagram coordinates
 * @param {{x: number, y: number, zoom: number, width: number, height: number}} view Viewport and
 * size of the view
 * @param {{width: number, height: number}} size Size of the inspector in screen pixels
 * @returns {{x: number, y: number}} Its top-left corner in screen pixels
 */
export function inspectorPlacement(box, view, size) {
  const left = box.x * view.zoom + view.x;
  const top = box.y * view.zoom + view.y;
  const right = left + box.width * view.zoom;
  const bottom = top + box.height * view.zoom;
  const x = (left + right - size.width) / 2;
  const above = top - GAP - size.height;
  const isInView =
    right > 0 && bottom > 0 && left < view.width && top < view.height;
  if (!isInView) return { x, y: above };
  const highestY = view.height - size.height - MARGIN;
  const below = bottom + GAP;
  const y =
    above < MARGIN && below <= highestY
      ? below
      : between(above, MARGIN, highestY);
  return { x: between(x, MARGIN, view.width - size.width - MARGIN), y };
}
