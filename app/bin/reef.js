#!/usr/bin/env node
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import express from "express";
import { builtTalaPath } from "../program/builtTala.js";
import { startReef } from "../server/startReef.js";

// Run as reef [dir] from a clone of Reef, with the app built into dist.
const APP_DIR = fileURLToPath(new URL("../dist", import.meta.url));

await startReef({
  args: process.argv.slice(2),
  serveApp: existsSync(APP_DIR) ? express.static(APP_DIR) : null,
  talaPath: builtTalaPath(),
  // Load the editor's JSX and styles directly when running from a checkout.
  async renderDiagram(source, id, options) {
    const { runnerImport } = await import("vite");
    const { module } = await runnerImport(
      fileURLToPath(
        new URL(
          "../src/components/renderer/renderDiagram.jsx",
          import.meta.url,
        ),
      ),
      { root: fileURLToPath(new URL("..", import.meta.url)) },
    );
    return module.renderDiagram(source, id, options);
  },
});
