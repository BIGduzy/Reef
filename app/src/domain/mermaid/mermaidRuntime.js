let mermaidReady;

/**
 * Loads and initializes Mermaid
 *
 * Mermaid is loaded and initialized on the first call, later calls get the same instance.
 *
 * @returns {Promise<Object>}
 */
export function loadMermaid() {
  // Mermaid's default export, because its bundled build ships a vulnerable DOMPurify
  // (GHSA-m4gq-x24j-jpmf).
  mermaidReady ??= import("mermaid").then(({ default: mermaid }) => {
    const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: dark ? "dark" : "neutral",
      // Stops Mermaid from drawing its own syntax error diagram into document.body when a render
      // fails.
      suppressErrorRendering: true,
    });
    return mermaid;
  });
  return mermaidReady;
}
