// Lowest zoom level of a canvas. Fitting the view can't zoom out further than this, and React
// Flow's default of 0.5 is too high to fit a large diagram.
export const MIN_ZOOM = 0.1;
