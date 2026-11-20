#!/usr/bin/env node
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { DEFAULT_WORKING_DIR, projectApi } from "../server/projectApi.js";

// Run as reef [working dir]. Serves the built app and the diagrams in the working directory on
// localhost only.
const HOST = "127.0.0.1";
const PORT = Number(process.env.PORT ?? 4321);
const APP_DIR = fileURLToPath(new URL("../dist", import.meta.url));

const workingDir = process.argv[2]
  ? resolve(process.argv[2])
  : DEFAULT_WORKING_DIR;

if (!existsSync(APP_DIR)) {
  console.error("The app isn't built yet. Run npm run build first.");
  process.exit(1);
}

const app = express();
app.use(projectApi({ workingDir }));
app.use(express.static(APP_DIR));
app.listen(PORT, HOST, () => {
  console.log(`Reef is reading ${workingDir}`);
  console.log(`Open http://${HOST}:${PORT}`);
});
