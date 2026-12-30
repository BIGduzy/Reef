import { create } from "zustand";

// Source panel mode that comes after each mode.
const NEXT_SOURCE_PANEL_MODE = { closed: "fixed", fixed: "fit", fit: "closed" };

/**
 * Store for app-wide preferences
 */
export const useConfigStore = create((set) => ({
  // Layout engine the user prefers for diagrams.
  layoutEngine: "dagre",
  // Names of the layout engines outside the browser that can be used.
  layoutPrograms: [],
  // How the source panel is shown. "fixed" has a set width where long lines scroll, "fit" is as
  // wide as its longest line and "closed" hides it.
  sourcePanelMode: "fixed",

  // Sets the preferred layout engine.
  setLayoutEngine: (engine) => set({ layoutEngine: engine }),

  // Records which layout engines outside the browser can be used.
  setLayoutPrograms: (engines) => set({ layoutPrograms: engines }),

  // Switches the source panel to the next mode, from closed to fixed to fit and back to closed.
  cycleSourcePanelMode: () =>
    set((state) => ({
      sourcePanelMode: NEXT_SOURCE_PANEL_MODE[state.sourcePanelMode],
    })),
}));
