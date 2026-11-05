# Layout steps

Which steps lay a parsed diagram out, and where can they stop?

```mermaid
flowchart TD
    classDef pipeline  fill:#8fb8fb,stroke:#2f6fed,color:#102040

    subgraph layoutSteps [Layout steps]
        findLayoutEngine{Find layout engine}
        layOutGraph[Lay out graph]
    end
    class findLayoutEngine,layOutGraph pipeline

    parsed([Parsed diagram]) --> findLayoutEngine
    findLayoutEngine -->|found| layOutGraph
    findLayoutEngine -->|type not laid out| notLaidOut([Committed without positions, drawn read-only])
    findLayoutEngine -->|no graph or no engine| layoutFailed([Error shown, previous diagram kept])
    layOutGraph -->|laid out| committed([Matched set committed])
    layOutGraph -->|error| layoutFailed
```

A type that isn't laid out (Sequence, Pie, …) is committed without positions; Reef doesn't support
editing it, so it opens in the read-only view. A type that is laid out but can't be (the text isn't
a graph of that type, the preferred engine doesn't exist, or the engine fails) is a layout error:
the error is shown with "Can't lay out:" and the previous diagram stays.

Before laying out, each node gets its drawn size: width is the larger of 160 px and 8 px per label
character plus 32 px, height is 56 px, and a diamond is 1.6 times wider at a 1.8 : 1 ratio. In the
drawn result, relation ends stop 7 px outside the shape (outside the diamond's outline for a
decision), a relation from a node to itself loops round its right side, and "+ Label" sits halfway
along the drawn line.

Entry points: none of their own; the layout steps run as part of `flows/editSource.md`.
Steps: `app/src/pipeline/editSource.js`. Used by: `flows/editSource.md`.
Sizes and routes: `app/src/domain/geometry/drawnGeometry.js`, `routePath.js`.
