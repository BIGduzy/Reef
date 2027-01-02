# Document bridges

Reef owns file access, the editable draft, graph checks, layout, review and saving. A bridge understands one source language. It resolves identifiers and references and translates visual commands into changes to the owning files. The browser has a built-in Mermaid bridge. The local server can start one trusted Node bridge selected at startup. No directory scan discovers or executes plugins.

## Transport

The server passes the authorized root and optional configuration path as arguments. Each line on standard input is a JSON object with `id`, `method` and `params`. Reply with one line containing `id` and either `result` or an `error` message. Use standard error for logging. A source map is an object keyed by relative paths with forward slashes. Each value is the exact UTF-8 text of one file. No headers or delimiters are added. File changes are arrays of `{path, text}` where a null text means deletion.

| Method | Input | Result |
| --- | --- | --- |
| `sources` | None | `{extensions}` with the allowed suffixes |
| `documents` | `files` | Documents with a stable `id`, `title`, `paths`, `readOnly` reasons by path and `can` capabilities |
| `authorize` | `paths` | An empty object or `{refused}` with a reason |
| `views` | `files` | View ids and titles for the document |
| `validate` | `files` | All diagnostics with severity, message and available path and line |
| `graph` | `files, view` | `{type, graph, can}` including stable item ids and optional source locations |
| `edit` | `files, view, command` | `{files}` with targeted changes or `{refused}` |
| `diff` | `before, after` | All proposals, including changes with no drawn item |
| `apply` | `base, from, into, changes` | Selected proposals rebased onto the target as `{files}` or `{refused}` |

## Navigation

The first view is the overview. Nodes and boundaries can provide a `navigateTo` view id. Reef only offers links to other views in the current document. Clicking a linked node follows its link. The arrow also opens the destination, including on boundaries. Use **…** to select a linked node for inspection and editing. Back retraces the current path, skipping removed views. Overview clears the path. Switching views keeps the same draft and review.

A bridge can supply an optional `primaryLink` object with `title` and `url` on a graph or a node. Reef displays the graph link beside the active view and the node link in its inspector. External links open in a separate tab and must use HTTP or HTTPS without embedded credentials.

## Source and view controls

A document with `can.sourceFiles` exposes its authorized files to the shared source editor. The selected file is part of the same draft as the canvas. A graph or item can supply an `origin` with a file and one-based line number. The file picker and view header each use the read-only policy for their own source. A protected input elsewhere in the document leaves authored views editable. Optional document `syntax` supplies `keywords` and a `lineComment` string for basic highlighting.

Reef owns the panel, sizing, inline controls and decisions. A bridge can pair zero-based, half-open line ranges in `spans` (base file) with `incomingSpans` (disk file) on each single-file proposal. An insertion has an empty base range. Reef maps these ranges into the draft and applies the same proposal IDs used on the canvas. A title uses item kind `title` with the view ID. Whole-file repairs stay in the change list.

A graph can supply `legend` entries with a title, shape and style. For views with `can.hide`, the bridge supplies `available` elements with an ID, label and hidden flag. Selecting one sends `showNode` with its ID. The bridge decides how to restore the view rule.

## Review

Each proposal has an id, a fingerprint of its contents, a title, a mark, paths, changed parts and affected items by view. A part has a name and its before and after text. Item references carry a view and a before or after pair of kind and id. Optional `needs`, `provides`, `removes`, `touches` and half-open line spans describe dependencies and overlaps. A decision names the proposal id and fingerprint. A bridge can also accept a subset of part names. Reef never uses the position or label of a stable edge as its identity.

The common base stays fixed while new snapshots arrive. The two comparisons are base to draft and base to disk. The browser stores decisions with the draft until a save succeeds. Read-only inputs refresh from disk on both sides. A review projects earlier rejections out of the incoming side and applies accepted proposals to the current draft. Each changed graph returns through the source and layout pipeline. A view present in only one revision has an empty opposite pane. Rejected declarations block the proposals that depend on them. Other changes remain available. Invalid revisions list file differences and keep the last valid diagram visible. Acceptance waits for a valid revision.

## Local file service

Only the server calls `sources`, `documents` and `authorize`. It validates loopback requests, serializes file operations, checks each path and asks the bridge to authorize write targets. A save supplies the project identity, expected contents and file changes. The server validates the updated model and checks the revision again before installing files. It refuses stale saves with HTTP 409. Watch events from other clients and disk edits enter the same review path.

A private journal records originals and replacements before installation. It is also an exclusive claim on a save in progress. Recovery uses file identity and contents to undo its own replacements and preserves intervening writes. If the editor cannot fully restore a prior revision, the recovery directory retains the record with a `.conflict.json` suffix and Reef reports its location. On Linux, process start time and boot ID distinguish a live editor from a reused PID. The journal lives outside the workspace. A different filesystem can require temporary links alongside a source during installation. A transaction protects against interrupted saves, while independent programs can still observe intermediate file versions.
