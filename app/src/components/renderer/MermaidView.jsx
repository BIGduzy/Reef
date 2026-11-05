import { useEffect, useState } from "react";
import { loadMermaid, render as renderMermaid } from "../../domain/mermaid";
import { Loading } from "../ui/Loading";
import { ZoomPane } from "./ZoomPane";

let renderCount = 0;

/**
 * Read-only view of a diagram using Mermaid
 *
 * Uses the mermaid renderer to parse and render from mermaid source text. A failed render keeps the last good view on screen.
 *
 * @param {Object} props
 * @param {string} props.source Mermaid source text of the diagram
 * @returns {JSX.Element}
 */
export function MermaidView({ source }) {
  const [svg, setSvg] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    // Rendering a large diagram blocks the main thread for a moment. Deferring it lets the browser
    // paint other pending changes first, instead of freezing until the render finishes.
    const timer = setTimeout(() => {
      loadMermaid()
        .then((mermaid) =>
          renderMermaid(`diagram-${++renderCount}`, source, mermaid),
        )
        .then((renderedSvg) => {
          if (cancelled) return;
          setSvg(renderedSvg);
          setError(null);
          setLoading(false);
        })
        .catch((err) => {
          if (cancelled) return;
          setError(err.message);
          setLoading(false);
        });
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [source]);

  if (!svg && loading) {
    return <Loading />;
  }

  if (!svg) {
    return <p className="editor-empty">Can't preview: {error}</p>;
  }

  return (
    <div className="read-only-view">
      <ZoomPane html={svg} />
    </div>
  );
}
