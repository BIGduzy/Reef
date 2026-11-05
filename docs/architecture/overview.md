# Overview

What are the layers and which way do dependencies point?

```mermaid
flowchart TD
    classDef component fill:#7fd6ad,stroke:#1f9d7c,color:#0e3324
    classDef pipeline  fill:#8fb8fb,stroke:#2f6fed,color:#102040
    classDef editing   fill:#f9c877,stroke:#b4790a,color:#402a05
    classDef domain    fill:#6fd0d9,stroke:#1b8a93,color:#0b3335
    classDef store     fill:#c3a6e8,stroke:#6b3fa0,color:#2a1340

    subgraph react [React]
        components[Components<br/>render, route, wire events]
    end
    pipeline[Pipeline<br/>run steps, commit results]
    editing[Editing<br/>commands, rules, gesture machines]
    domain[Domain<br/>parse, serialize, layout, geometry]
    stores[(Stores<br/>state only)]

    components --> pipeline
    components --> editing
    components --> stores
    components --> domain
    pipeline --> editing
    pipeline --> domain
    pipeline --> stores
    editing --> domain
    class components component
    class pipeline pipeline
    class editing editing
    class domain domain
    class stores store
```

The stores import nothing from the other layers (they would be allowed to import Domain for types
and defaults; they don't need to).

Folders: `app/src/components/`, `app/src/pipeline/`, `app/src/editing/`, `app/src/domain/`,
`app/src/stores/`. `app/src/main.jsx` renders the app and starts the first parse of every diagram.
Checked by `npm run check:architecture` (`app/.dependency-cruiser.cjs`).
