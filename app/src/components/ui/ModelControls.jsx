import { useState } from "react";

/** View-specific notation and a searchable list of elements outside this view. */
export function ModelControls({ graph, apply }) {
  const [panel, setPanel] = useState(null);
  const [query, setQuery] = useState("");
  const toggle = (name) => {
    setPanel(panel === name ? null : name);
    setQuery("");
  };
  const available = graph.available ?? [];
  const matches = available.filter(({ id, label }) =>
    (label + " " + id).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <div
      className="model-controls"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") setPanel(null);
      }}
    >
      {panel === "legend" && (
        <div
          className="legend-panel model-menu nowheel"
          aria-label="View legend"
        >
          {graph.legend.map(({ title, shape, style }, i) => (
            <div className="legend-row" key={i}>
              <span
                className="legend-swatch"
                data-shape={shape}
                style={{
                  backgroundColor: style.fill,
                  borderColor: style.stroke,
                }}
              />
              <span>{title}</span>
            </div>
          ))}
        </div>
      )}
      {panel === "elements" && (
        <div className="legend-panel model-menu nowheel">
          <input
            type="search"
            autoFocus
            aria-label="Find an element"
            placeholder="Find an element…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {matches.length === 0 && <span>No matching elements</span>}
          {matches.map(({ id, label, hidden }) => (
            <button
              type="button"
              key={id}
              onClick={() => {
                apply({ kind: "showNode", node: id });
                setPanel(null);
              }}
            >
              <span>
                {label}
                {hidden && <strong> · Hidden</strong>}
              </span>
              <small>{id}</small>
            </button>
          ))}
        </div>
      )}
      {!!graph.legend?.length && (
        <button
          type="button"
          className="change-toggle"
          aria-expanded={panel === "legend"}
          onClick={() => toggle("legend")}
        >
          Legend
        </button>
      )}
      {apply && graph.can?.hide && available.length > 0 && (
        <button
          type="button"
          className="change-toggle"
          aria-expanded={panel === "elements"}
          title="Restore hidden elements or show other elements in this view"
          onClick={() => toggle("elements")}
        >
          Show elements
        </button>
      )}
    </div>
  );
}
