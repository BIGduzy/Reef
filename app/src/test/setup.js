// Setup for every test file. Test files that run in Node have no window and skip the browser
// stand-ins.
if (typeof window !== "undefined") {
  // Without Vitest globals, Testing Library can't clean up after each test on its own. Waits get as
  // long as a full parse and layout can take.
  const { cleanup, configure } = await import("@testing-library/react");
  const { afterEach } = await import("vitest");
  afterEach(cleanup);
  configure({ asyncUtilTimeout: 4000 });

  // jsdom has no matchMedia. Mermaid calls it to pick a light or dark theme, which doesn't matter
  // for parsing.
  window.matchMedia ??= (query) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  });

  // React Flow measures its pane and nodes, but jsdom has no layout. Every element reports a fixed
  // size, and resize observers report it once when they start observing.
  globalThis.ResizeObserver = class {
    constructor(callback) {
      this.callback = callback;
    }
    observe(target) {
      this.callback(
        [{ target, contentRect: { width: 800, height: 600 } }],
        this,
      );
    }
    unobserve() {}
    disconnect() {}
  };
  window.DOMMatrixReadOnly ??= class {
    constructor() {
      this.a = 1;
      this.d = 1;
      this.m22 = 1;
    }
  };
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get: () => 100,
  });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    configurable: true,
    get: () => 50,
  });
  // jsdom has no layout for text either, and the source editor measures text ranges.
  Range.prototype.getClientRects ??= () => [];
  Range.prototype.getBoundingClientRect ??= () => ({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    toJSON() {},
  });
  // jsdom has no hit testing, and React Flow asks for the element under the pointer while a
  // connection is dragged.
  document.elementFromPoint ??= () => null;
  Element.prototype.getBoundingClientRect = function () {
    return {
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 100,
      bottom: 50,
      width: 100,
      height: 50,
      toJSON() {},
    };
  };
}
