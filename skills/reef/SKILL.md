---
name: reef
description: Work with Mermaid diagrams (.mmd files) in Reef, the visual Mermaid editor. Use when reading, creating, changing or reviewing diagrams in a Reef project, exporting diagrams as HTML for Lavish, or helping the user run or install Reef.
---

# Working with Reef

Reef is a visual editor for Mermaid diagrams. The user runs it in a folder of `.mmd` files and edits the diagrams in the browser. The files stay the source of truth. Reef writes every change the user makes straight to its file, and it watches the folder for changes made by anyone else, such as you.

When you change a diagram file, Reef doesn't take your change silently. It opens a review where the user sees their version and yours side by side, and accepts or rejects your change, all at once or one node, edge or subgraph at a time.

## Before you change a diagram

Read the file again right before you change it, even when you read it earlier in the conversation. The user may have edited the diagram in Reef since then, and Reef saves those edits to the file at once. Writing a version you read earlier throws away their work.

Change only what the task needs. Keep the diagram's ids, labels, styles and order as they are, so the review shows just your change. Reef may have rewritten parts of the file after a visual edit, such as the order of lines or the spacing. That is the user's version now, so build on it.

Write valid Mermaid. A file that doesn't parse can't be accepted in the review.

## After you change a diagram

Tell the user which diagrams you changed and that they can review them in Reef. The review stays open until they decide, and you don't need to wait for it unless your next step depends on the diagram.

When you need the outcome, read the file again.

- It holds your text. The user accepted your change.
- It holds a mix of both. The user accepted some of your changes and rejected the rest. Treat the mix as their decision.
- It holds their earlier text again. The user rejected your change, and Reef wrote their version back.

## When the user rejects a change

A rejection is an answer, not an error. Don't write the same change again. Ask the user what they want instead, or propose a different change and say how it differs. When only part of a change was rejected, keep the part they accepted and leave the rest unless they ask for it.

If you write a file again while its review is still open, your new text replaces the earlier change in that review.

## New and deleted files

A new `.mmd` file appears in Reef without a review, and the user can open it from the path at the top. Deleting a file opens a review that removes the diagram, which the user can reject to bring the file back. Ask before deleting a diagram.

## Diagrams Reef can edit

Reef edits flowcharts (with subgraphs), class diagrams, state diagrams (with composite states), mindmaps and C4 diagrams (`C4Context`, `C4Container`, `C4Component`, `C4Dynamic` and `C4Deployment`, not `c4-beta`). It shows other Mermaid diagram types read only, so the user reviews your changes to those but edits them as text.

## Exporting a diagram for Lavish

Run `reef export docs/flow.mmd --fragment --lavish` from the project root. Insert the entire fragment inline in the body of the artifact, including its style and script. Keep it outside any `.mermaid` container so Lavish preserves the Reef drawing. The export includes the diagram path relative to the working directory, or only the filename for a file outside it. Omit `--lavish` for script-free HTML with ordinary annotations.

For any diagram that can be edited in Reef, use the requested engine with `--layout dagre` or `--layout tala`. For example, `reef export docs/flow.mmd --layout tala --fragment --lavish` uses TALA for compact placement and right-angled lines. Dagre is the default, except for mindmaps. They are radial, or the tidy tree their text asks for, and also take `--layout radial` and `--layout tidy-tree`. Keep the same engine when refreshing the artifact. The fragment records it in `data-layout`. If TALA is unavailable, report that to the user and keep the previous artifact. Omit `--layout` for read-only diagrams.

For a page with just one diagram, run `reef export docs/flow.mmd --lavish -o flow.html`. Without `-o`, Reef prints the HTML.

When the user wants a Lavish review, open the finished artifact in the environment that holds the file, for example with `npx -y lavish-axi flow.html`. Check which machine or sandbox is running Lavish and which port it listens on. If the user is elsewhere, use that environment's browser preview or forward the port from that same environment. Recheck the session and forwarding when switching environments. Tell the user which side of the connection you verified.

For interactive pages, link the surrounding text to the drawing with `[data-node-id]`, `[data-subgraph-id]` and `g[data-edge-id]`. Edges expose `data-source`, `data-target` and `data-relation`. To compare layouts, export a fragment for each engine and scope these selectors to each `.reef-diagram`. The two fragments have distinct HTML IDs and share the same source IDs.

Keep the diagram's feedback controls accessible. Reviewers can turn off **Diagram feedback** for Lavish text selection and ordinary annotations. Read-only diagram types use ordinary annotations throughout.

A comment with `target.type` equal to `reef` carries the diagram path, layout, element kind and ID. Edges include source, target and relation. Class members include the part, member text and index. Check these against the current diagram before editing, especially if multiple edges share endpoints. Treat the path as a hint within the project. For ordinary annotations, match the selector and text to the exported HTML.

Read the `.mmd` file again, apply the requested changes there and export again. Replace just that fragment in a larger artifact, keeping the surrounding text and interactions intact. For a standalone page, export to the same path. Lavish reloads it. If the user changes or rejects the edit in Reef, refresh the export from the file they kept.

## Running Reef

The user usually runs Reef themselves. If they ask you to, start it in the folder with the diagrams.

```sh
reef                 # reads the current folder and opens the browser
reef docs/diagrams   # reads another folder
reef --no-open       # prints the address instead of opening the browser
```

Reef keeps running until it is stopped. Run it in the background or in a terminal of its own. Each Reef picks the first free port from 4321, so several folders can be open at once.

## Installing Reef

Reef comes as a zip for each platform from the releases at https://github.com/BIGduzy/Reef/releases. Unzip it and run the install script in it.

- Linux and WSL `sh install.sh`, which installs `reef` in `~/.local/bin`
- Windows `powershell -ExecutionPolicy Bypass -File install.ps1`, which installs `reef.exe` and adds it to the PATH

Check the install with `reef --version`.
