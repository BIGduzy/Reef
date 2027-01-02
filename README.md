# Reef

Reef is a simple, browser-based visual editor for [Mermaid](https://mermaid.js.org) diagrams. It opens the `.mmd` files in a directory in your browser, lets you edit diagrams by hand (or as text), and writes every change back to the file as plain Mermaid text. The files stay the source of truth, so they keep working in Git, in your docs and with every other Mermaid tool.

Reef also has a diff view (see below) for changes made to the files outside the editor. This is handy when you pull from a remote, or when an agent changes your files.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/editor-dark.gif">
  <img alt="Dragging out, coloring and connecting a step, putting a step in a subgraph and typing a step in the Mermaid text of a flowchart, then dragging out a class in a class diagram and an idea in a mindmap" src="docs/images/editor-light.gif">
</picture>

## Contents

- [Features](#features)
- [Install](#install)
- [Usage](#usage)
- [Working with agents](#working-with-agents)
- [Develop](#develop)
- [License](#license)

## Features

- **Visual editing.** Add, connect, rename, move and delete nodes, edges and groups on the canvas. The Mermaid text next to the diagram updates live, and you can edit it too (even for diagram types without a visual editor yet).
- **Plain files.** Every change is written straight to its `.mmd` file. There is no project file and no database.
- **Diff view.** A diagram changed outside Reef opens a review with both versions side by side and the text differences. Accept (✓) or reject (×) individual titles, nodes, edges and groups on the canvas, style classes in the legend, or lines in the source panel. You can also accept or reject all remaining changes at once.
- **Two layout engines.** Pick Dagre or [TALA](https://d2lang.com/tour/tala) in the status bar, for any diagram you can edit. Mindmaps also have a radial layout, which is their default, and a tidy tree. TALA places nodes more compactly and draws relations with right angles, but takes longer on large diagrams.
- **Every Mermaid diagram.** Diagram types Reef can't edit yet are shown read only, so you can still view them and edit their text.
- **A directory at a time.** Reef reads the given directory and all directories below it, and shows every diagram in its place in that structure. Open any of them in tabs, create, rename, move and delete diagrams, and switch to another directory by double-clicking its name at the top.
- **Local only.** Reef runs on your computer and only listens on `127.0.0.1`. It has a small local server for the file watcher and some agent interaction.
- **Keyboard shortcuts.** Add the next step with `N`, connect with `R`, wrap a node in a subgraph with `G`, cycle its color with `C` and change its shape with the number keys. On a flowchart Start with an outgoing arrow, `R` moves that arrow to a new target. The arrow keys walk the diagram. Press `?` in the editor for the full list.

### Visual editor support

- Flowchart
- Class diagram
- State diagram
- Mindmap
- C4 diagram (context, container, component, dynamic and deployment), which also suits the diagrams of an [arc42](https://arc42.org) document

Any other Mermaid diagram, such as a sequence diagram, opens read only, drawn by Mermaid itself.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/read-only-dark.png">
  <img alt="A sequence diagram shown read only" src="docs/images/read-only-light.png">
</picture>

### Diff viewer

When a file changes while Reef is running, both versions open together. Keep editing your draft on the left. The right side shows proposed changes with the same pan and zoom. Use **All changes** to see changes outside the drawing, including comments, file additions and deletions. You can decide on the canvas, in the list or in the source panel. Separate Mermaid lines have independent decisions, including parallel arrows. Choosing an added or removed node on the canvas also handles its attached arrows. Use the list or source panel to decide on those separately.

Reef compares the draft and the latest disk contents with their last shared version. It pauses saves for that document during review. Accepting all keeps independent draft edits. Where edits conflict, **Accept non-conflicting** leaves those decisions open. **Take incoming** applies the selected proposal, and **Reject** keeps your version. A rejected proposal stays rejected when another part changes. A change to that proposal brings it back. A broken incoming version keeps the last valid diagram visible with diagnostics.

Keep the browser tab open while editing. Reloading the same tab recovers unsaved drafts and review decisions from browser session storage. A stale save brings the newer revision into review. A file transaction journal under `~/.reef/recovery` lets the next session restore interrupted saves without replacing intervening edits. Reef uses a private temporary directory when the workspace contains the normal recovery location. If a newer edit prevents a full rollback, Reef shows the location of the saved versions. Filesystems must support hard links. Reef can open a folder through a symbolic link. It displays linked Mermaid files with targets inside that folder. Edit the original file to save changes. Another program can briefly see individual replacements during a multi-file save.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/review-dark.gif">
  <img alt="A review of an agent's change, where the new step is accepted and the rename rejected" src="docs/images/review-light.gif">
</picture>

## Install

Reef has a small Node.js server that watches your files to update your diagrams live, and the editor runs in your browser. There is a build for Linux x64, Linux arm64 (both also for WSL) and Windows x64. There is no macOS build yet.

1. Download the zip for your system from the [latest release](https://github.com/BIGduzy/Reef/releases/latest), such as `reef-0.0.3-linux-x64.zip` or `reef-0.0.3-windows-x64.zip`.
2. Unzip it.
3. Run the install script in the unzipped directory.

On Linux or WSL

```sh
sh install.sh
```

This puts `reef` in `~/.local/bin`. The script tells you how to add that directory to your `PATH` when it isn't there yet.

On Windows, in PowerShell

```powershell
powershell -ExecutionPolicy Bypass -File install.ps1
```

This puts `reef.exe` in `%LOCALAPPDATA%\Programs\reef` and adds that directory to your `PATH`. Open a new terminal afterwards.

Check the install with `reef --version`. Set `REEF_INSTALL_DIR` before running the script to install somewhere else. The release also has `checksums.txt` to check the zips against.

## Usage

Run `reef` in a directory with Mermaid diagrams.

```sh
cd my-project/docs
reef
```

Reef reads the diagrams in that directory and the directories below it, and then opens the editor in your browser. Give a directory to read another one, such as `reef docs/architecture`. Stop Reef with Ctrl+C.

Each Reef picks the first free port from 4321, so you can run one for each project at the same time. One Reef on Windows and one in WSL can't tell each other's ports apart, so give one of them another port with `--port`.

| Option | What it does |
| --- | --- |
| `--port <number>` | Listens on this port only. Without it Reef uses port 4321, or the next free port when that one is taken |
| `--no-open` | Doesn't open the browser. Reef prints the address to open |
| `-v`, `--version` | Shows the version of Reef. The app shows it in the status bar too |
| `-h`, `--help` | Shows the options |

Press `?` in the editor for its keyboard shortcuts.

### Export a diagram as HTML

```sh
reef export docs/architecture/overview.mmd -o overview.html
reef export docs/architecture/overview.mmd --layout tala --fragment --lavish
```

`reef export` reads the diagram on disk and writes a standalone HTML page that works offline. Diagrams you can edit in Reef keep the editor's shapes and colors. Read-only diagram types use Mermaid, as in the editor. Reef creates the output directory if needed. Leave out `-o` to print the HTML to standard output.

Diagrams you can edit use Dagre by default, except mindmaps, which are radial or the tidy tree their text asks for. Choose `--layout dagre` or `--layout tala` to set the layout of one export, or for a mindmap also `--layout radial` or `--layout tidy-tree`. TALA requires a build that includes it. If the requested layout is unavailable, the export fails and preserves the previous file. Omit `--layout` for read-only diagrams.

Use `--fragment` to include a diagram in a larger HTML artifact. Insert the entire fragment into the body of the page. The default export includes its own styles and needs no scripts or running Reef server.

For an interactive review, open the finished page in [Lavish](https://github.com/kunchenguid/lavish-axi), for example with `npx -y lavish-axi overview.html`. If Lavish runs in a sandbox or on another machine, use that environment's browser preview or forward its listening port to your computer. Check the address again when you switch environments.

Add `--lavish` to a page or fragment to include diagram feedback for the diagram types Reef can edit. Keep the inline script with the drawing. In Lavish, click a node, arrow, label, subgraph or class member. **Context for the agent** shows the file, layout, element ID and details such as an arrow's endpoints. Choose **Queue feedback**, then **Send to Agent** in Lavish. Turn off **Diagram feedback** to use Lavish's ordinary text and element annotations.

The interactive export includes the source path relative to the directory you run Reef from, or just the filename for a file outside it. Run from the project root to distinguish diagrams in different folders. The controls stay hidden outside Lavish. An agent can update the `.mmd` file and export the page or fragment again. Lavish reloads the artifact when the file changes.

### Document bridges

Standalone Reef treats each Mermaid file as one document with one view. A trusted bridge can present several files as one document with a view picker. Every view shares the same draft, review decisions, graph checks, compatible layout engines and save operation. The bridge identifies facts and applies changes to their source files. The same source panel adds a file picker when the document exposes several files. Select a location in the inspector or change list to open that file.

Use the owning tool's launcher where available. To run a trusted bridge directly, use a build of Reef with the following options.

```sh
reef /path/to/workspace --bridge /path/to/bridge.mjs --bridge-node /path/to/node --bridge-config /path/to/config.json
```

Only the command line can select a bridge program. Choose one you trust, as it runs with your permissions. A Node checkout uses its own Node executable by default. Bridge mode fixes the folder for the session. The launcher can supply a configuration file as data. See the [document bridge protocol](docs/architecture/documents.md) for source maps, review choices and file authorization.

## Working with agents

An agent changes diagrams the same way it changes any other file. Reef turns each change into a review, so nothing an agent writes slips in unseen. Your agent works best with Reef when it knows how Reef behaves. It should read a diagram again right before changing it, because Reef saves your edits straight away, and it should take a rejected change as your answer instead of writing it again.

The Reef skill teaches an agent exactly that, and how to run and install Reef. It is in every release zip and in this repository, in `skills/reef/SKILL.md`.

### Install the skill

The [skills](https://github.com/vercel-labs/skills) command installs the skill for Claude Code, Codex, Cursor, OpenCode and many other agents. It needs Node.js 22.20 or later.

```sh
npx skills add BIGduzy/Reef -g
```

It asks which agents to install the skill for. With `-g` the skill is available in every project. Leave it out to install the skill in the current project only, so you can commit it and share it with everyone working on that project.

The skill is also in the unzipped release. Run `npx skills add ./skills -g` there to install that copy, or copy the `skills/reef` directory into your agent's skills directory yourself, such as `~/.claude/skills` for Claude Code.

Agents without skills can still use the same `SKILL.md`. Point them at it from their instructions file, such as `AGENTS.md`, or paste its text there.

## Develop

Reef needs Node 22 or later to build, and [Go](https://go.dev/dl) for the TALA layout. Without Go everything else works, with TALA disabled.

```sh
cd app
npm install
npm run dev      # editor with hot reload, reading docs/architecture
npm test         # all tests
npm run build:tala   # builds the TALA layout into tala/bin
npm run build    # builds the app into app/dist
npm start        # runs the reef command on the built app
npm run build:program   # builds the reef program for this platform into app/out
```

The reef program is a copy of Node holding Reef's server, the built app, the file watcher and the TALA layout. Building it needs Node from nodejs.org, because some Linux packages of Node can't hold a program. Set `REEF_VERSION` to build it with a version, which it shows in the status bar and with `--version`. [docs/releasing.md](docs/releasing.md) explains how a release is made.

`docs/architecture` describes how Reef is built, and `docs/architecture/GUIDELINES.md` holds the rules for its code.

## License

Reef is released under the [MIT License](LICENSE). The TALA layout is part of [D2](https://github.com/d2lang/d2), which is under the Mozilla Public License 2.0. Every release zip has the licenses of the code it brings in `THIRD_PARTY_NOTICES.txt`.
