# Reef

Reef is a visual editor for Mermaid diagrams. It opens the `.mmd` files in a folder in your browser, lets you edit flowcharts, class diagrams, mindmaps and state diagrams by hand, and writes every change back to the file as plain Mermaid text. Changes made to the files outside Reef show up as a review you can accept or reject.

## Install

Reef is one program without anything else to install. Linux and WSL run the Linux build, Windows runs the Windows build. There is no macOS build yet.

On Linux or WSL

```sh
curl -fsSL https://github.com/BIGduzy/Reef/releases/latest/download/install.sh | sh
```

This puts `reef` in `~/.local/bin`. The script tells you how to add that folder to your `PATH` when it isn't there yet.

On Windows, in PowerShell

```powershell
irm https://github.com/BIGduzy/Reef/releases/latest/download/install.ps1 | iex
```

This puts `reef.exe` in `%LOCALAPPDATA%\Programs\reef` and adds that folder to your `PATH`. Open a new terminal afterwards.

Both scripts check the download against the checksums of the release. Set `REEF_VERSION` to a release such as `0.1.0` to install that one instead of the latest, or `REEF_INSTALL_DIR` to install somewhere else.

You can also download the program for your system from the [releases page](https://github.com/BIGduzy/Reef/releases) and put it anywhere on your `PATH`.

## Use

Run `reef` in a folder with Mermaid diagrams.

```sh
cd my-project/docs
reef
```

Reef reads the diagrams in that folder and the folders below it, and opens the editor in your browser. Give a folder to read another one, such as `reef docs/architecture`. Reef only listens on `127.0.0.1`, so nothing outside your computer can reach it. Stop it with Ctrl+C.

| Option | What it does |
| --- | --- |
| `--port <number>` | Listens on this port only. Without it Reef uses port 4321, or the next free port when that one is taken |
| `--no-open` | Doesn't open the browser. Reef prints the address to open |
| `-v`, `--version` | Shows the version of Reef. The app shows it in the status bar too |
| `-h`, `--help` | Shows the options |

## Develop

Reef needs Node 22 or later to build.

```sh
cd app
npm install
npm run dev      # editor with hot reload, reading docs/architecture
npm test         # all tests
npm run build    # builds the app into app/dist
npm start        # runs the reef command on the built app
npm run build:program   # builds the reef program for this platform into app/out
```

The reef program is a copy of Node holding Reef's server, the built app and the file watcher. Building it needs Node from nodejs.org, because some Linux packages of Node can't hold a program. [docs/releasing.md](docs/releasing.md) explains how a release is made.

`docs/architecture` describes how Reef is built, and `docs/architecture/GUIDELINES.md` holds the rules for its code.
