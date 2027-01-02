import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import express from "express";
import { defineConfig } from "vite";
import { builtTalaPath } from "./program/builtTala.js";
import { layoutApi } from "./server/layoutApi.js";
import { localRequest, projectApi } from "./server/projectApi.js";

// Working directory of the dev server when REEF_DIR isn't set.
const DEFAULT_WORKING_DIR = fileURLToPath(
  new URL("../docs/architecture", import.meta.url),
);

// Serves the diagrams in the working directory to the dev server, the same way the reef command
// does. REEF_DIR sets the working directory.
function reefProject() {
  const workingDir = process.env.REEF_DIR
    ? resolve(process.env.REEF_DIR)
    : DEFAULT_WORKING_DIR;
  return {
    name: "reef-project",
    configureServer(server) {
      server.middlewares.use(
        express()
          .use(localRequest)
          .use(layoutApi({ talaPath: builtTalaPath() }))
          .use(projectApi({ workingDir })),
      );
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), reefProject()],
  // The version of the release being built, which the app shows.
  define: process.env.REEF_VERSION
    ? { __REEF_VERSION__: JSON.stringify(process.env.REEF_VERSION) }
    : {},
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
  // jsdom: Mermaid's parser touches window (matchMedia, initialize) even when
  // only extracting a graph model, not rendering SVG.
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.js"],
    // A test of the whole app waits for parses and layouts, each wait up to the four seconds
    // src/test/setup.js allows, so a test gets room for several of them.
    testTimeout: 20000,
  },
});
