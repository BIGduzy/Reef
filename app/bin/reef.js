#!/usr/bin/env node
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import express from "express";
import { builtTalaPath } from "../program/builtTala.js";
import { startReef } from "../server/startReef.js";

// Run as reef [dir] from a clone of Reef, with the app built into dist.
const APP_DIR = fileURLToPath(new URL("../dist", import.meta.url));

if (!existsSync(APP_DIR)) {
  console.error("The app isn't built yet. Run npm run build first.");
  process.exit(1);
}
await startReef({
  args: process.argv.slice(2),
  serveApp: express.static(APP_DIR),
  talaPath: builtTalaPath(),
});
