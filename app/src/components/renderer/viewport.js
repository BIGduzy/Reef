// Lowest zoom level of a canvas. Fitting the view can't zoom out further than this, and React
// Flow's default of 0.5 is too high to fit a large diagram.
export const MIN_ZOOM = 0.1;

// Highest zoom level a fit zooms in to, React Flow's default.
const MAX_FIT_ZOOM = 2;

// Room kept between the diagram and the edge of the view, or the panel over it, in screen pixels.
const FIT_MARGIN = 32;

// Panels drawn over the canvas that a fit keeps the diagram clear of.
const OVERLAYS = ".react-flow__panel, .editor-error-banner, .read-only-badge";

/**
 * Room each side of a view needs so a fitted diagram stays clear of the panels over it
 *
 * Each panel takes room on the side it lies against. A panel in a corner takes room on the side
 * where it costs the view the least, compared to the view's size in that direction.
 *
 * @param {HTMLElement} element Root element of the view's React Flow
 * @returns {{top: number, right: number, bottom: number, left: number}} Room in screen pixels
 */
export function overlayPadding(element) {
  const padding = { top: 0, right: 0, bottom: 0, left: 0 };
  const view = element.getBoundingClientRect();
  if (!view.width || !view.height) return padding;
  const overlays = [
    ...element.querySelectorAll(OVERLAYS),
    ...(element.parentElement?.querySelectorAll(
      ":scope > .editor-error-banner, :scope > .read-only-badge",
    ) ?? []),
  ];
  for (const overlay of new Set(overlays)) {
    const box = overlay.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    const room = {
      top: box.bottom - view.top,
      bottom: view.bottom - box.top,
      left: box.right - view.left,
      right: view.right - box.left,
    };
    // The side a panel lies against is the one it is nearest to, and across from it in the other
    // direction.
    const vertical = room.top < room.bottom ? "top" : "bottom";
    const horizontal = room.left < room.right ? "left" : "right";
    const costsVertically = room[vertical] / view.height;
    const costsHorizontally = room[horizontal] / view.width;
    const side = costsVertically <= costsHorizontally ? vertical : horizontal;
    padding[side] = Math.max(padding[side], room[side]);
  }
  return padding;
}

/**
 * Viewport that shows an area whole, centered in the room left between the given padding
 *
 * @param {{x: number, y: number, width: number, height: number}} area Area in diagram coordinates
 * @param {{width: number, height: number}} size Size of the view in screen pixels
 * @param {{top: number, right: number, bottom: number, left: number}} padding Room each side
 * needs, in screen pixels, on top of a small margin
 * @returns {{x: number, y: number, zoom: number}}
 */
export function fitViewport(area, size, padding) {
  const left = padding.left + FIT_MARGIN;
  const right = padding.right + FIT_MARGIN;
  const top = padding.top + FIT_MARGIN;
  const bottom = padding.bottom + FIT_MARGIN;
  const roomWidth = Math.max(size.width - left - right, 1);
  const roomHeight = Math.max(size.height - top - bottom, 1);
  const zoom = Math.min(
    MAX_FIT_ZOOM,
    Math.max(
      MIN_ZOOM,
      Math.min(
        roomWidth / Math.max(area.width, 1),
        roomHeight / Math.max(area.height, 1),
      ),
    ),
  );
  return {
    x: left + (roomWidth - area.width * zoom) / 2 - area.x * zoom,
    y: top + (roomHeight - area.height * zoom) / 2 - area.y * zoom,
    zoom,
  };
}

/**
 * Area that holds several areas
 *
 * @param {Object[]} areas Areas in diagram coordinates
 * @returns {{x: number, y: number, width: number, height: number}|null}
 */
export function unionOf(areas) {
  const boxes = areas.filter((box) => box && (box.width > 0 || box.height > 0));
  if (boxes.length === 0) return null;
  const left = Math.min(...boxes.map((b) => b.x));
  const top = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * Fits views to their diagrams together, clear of the panels over each of them
 *
 * Every view gets the same viewport. It shows the area all their diagrams cover together, with the
 * room the panels of any view need.
 *
 * @param {{instance: Object, element: HTMLElement}[]} views React Flow instance and root element
 * of each view
 * @param {Object} [options]
 * @param {number} [options.duration] Duration of the move in milliseconds, none by default
 * @returns {void}
 */
export function fitViews(views, { duration = 0 } = {}) {
  const shown = views.filter(({ element }) => element?.isConnected);
  if (shown.length === 0) return;
  const area = unionOf(
    shown.map(({ instance }) => instance.getNodesBounds(instance.getNodes())),
  );
  if (!area) return;
  const paddings = shown.map(({ element }) => overlayPadding(element));
  const padding = Object.fromEntries(
    ["top", "right", "bottom", "left"].map((side) => [
      side,
      Math.max(...paddings.map((p) => p[side])),
    ]),
  );
  const { width, height } = shown[0].element.getBoundingClientRect();
  const viewport = fitViewport(area, { width, height }, padding);
  shown.forEach(({ instance }) => instance.setViewport(viewport, { duration }));
}
