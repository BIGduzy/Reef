import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  DURATION_MS,
  NOTHING_ENTERING,
  easeOutCubic,
  frameBetween,
  startTransition,
  toModel,
} from "../../domain/geometry/layoutTransition";

function prefersReducedMotion() {
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
}

/**
 * Moves the view from the layout on screen to a new layout instead of jumping
 *
 * Returns the model to show in the current frame and the nodes and edges that are fading in. Once
 * the transition is done it returns the target itself.
 *
 * @param {Object} target Positional model with routes as drawn
 * @returns {{model: Object, entering: Object}}
 */
export function useLayoutTransition(target) {
  // What's on screen, so the next transition starts from there even if it interrupts this one.
  const shownRef = useRef(null);
  const transition = useMemo(
    () => startTransition(target, shownRef.current, prefersReducedMotion()),
    [target],
  );

  const [progress, setProgress] = useState({ transition: null, t: 1 });
  const t =
    progress.transition === transition ? progress.t : transition.from ? 0 : 1;

  useLayoutEffect(() => {
    if (!transition.from) return undefined;
    const startedAt = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      // A frame's timestamp is when the frame began, which can be just
      // before startedAt.
      const elapsed = Math.min(1, Math.max(0, (now - startedAt) / DURATION_MS));
      setProgress({ transition, t: elapsed });
      if (elapsed < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [transition]);

  const settled = t >= 1;
  const shown = settled
    ? transition.to
    : frameBetween(transition.from, transition.to, easeOutCubic(t));
  useLayoutEffect(() => {
    shownRef.current = shown;
  });

  if (settled) return { model: target, entering: NOTHING_ENTERING };
  return { model: toModel(shown), entering: transition.entering };
}
