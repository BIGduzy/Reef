// Builds the reef program for the platform it runs on, a copy of Node holding Reef's server, the
// built app, the file watcher's native part and the reef-tala program (if it is built), into out/.
// The licenses of the code in reef-tala go next to it. Run after the app is built into dist.
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";
import { APP_ASSET_PREFIX } from "./appAssets.js";
import { BUILT_TALA, TALA_NOTICES } from "./builtTala.js";
import { platformName, programFile, programName } from "./programName.js";

const require = createRequire(import.meta.url);
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DIST = join(ROOT, "dist");
const OUT = join(ROOT, "out");
// Marks the place in Node where a program's code goes, the same for every Node version.
const SEA_FUSE = "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2";

/**
 * Files in a folder and the folders below it, as paths from that folder
 *
 * @param {string} dir Folder to list
 * @returns {string[]}
 */
function filesIn(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)));
}

/**
 * Path of the file watcher's native part for this platform
 *
 * @returns {string}
 */
function watcherBinary() {
  const libc = process.platform === "linux" ? "-glibc" : "";
  return require.resolve(
    `@parcel/watcher-${process.platform}-${process.arch}${libc}/watcher.node`,
  );
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);

const script = join(OUT, "reef.cjs");
await build({
  input: join(ROOT, "program", "main.js"),
  platform: "node",
  logLevel: "warn",
  // The program needs Mermaid's lazy diagram imports in the same file.
  output: { file: script, format: "cjs", codeSplitting: false },
  transform: {
    define: {
      "import.meta.env.DEV": "false",
      "process.env.NODE_ENV": JSON.stringify("production"),
      ...(process.env.REEF_VERSION && {
        __REEF_VERSION__: JSON.stringify(process.env.REEF_VERSION),
      }),
    },
  },
  plugins: [
    {
      name: "inline-diagram-assets",
      load(id) {
        if (/\.(css|js)\?raw$/.test(id))
          return {
            code: readFileSync(id.slice(0, -4), "utf8"),
            moduleType: "text",
          };
      },
    },
    {
      name: "parcel-watcher-from-assets",
      resolveId: (id) =>
        id === "@parcel/watcher"
          ? join(ROOT, "program", "parcelWatcher.cjs")
          : null,
    },
  ],
});

const assets = Object.fromEntries(
  filesIn(DIST).map((file) => [
    `${APP_ASSET_PREFIX}${file.split(sep).join("/")}`,
    join(DIST, file),
  ]),
);
assets["watcher.node"] = watcherBinary();
if (existsSync(BUILT_TALA)) {
  assets[programFile("reef-tala", process.platform)] = BUILT_TALA;
  // The licenses of TALA ask for their text to come with the program.
  copyFileSync(
    TALA_NOTICES,
    join(OUT, `notices-${platformName(process.platform, process.arch)}.txt`),
  );
}

const blob = join(OUT, "reef.blob");
const config = join(OUT, "sea-config.json");
writeFileSync(
  config,
  JSON.stringify({
    main: script,
    output: blob,
    disableExperimentalSEAWarning: true,
    assets,
  }),
);
execFileSync(process.execPath, ["--experimental-sea-config", config], {
  stdio: "inherit",
});

// Node from a Linux distribution's package is often a small launcher around a shared library, which
// has no room for a program.
if (!readFileSync(process.execPath).includes(SEA_FUSE)) {
  console.error(
    `${process.execPath} can't hold a program. Build with Node from nodejs.org.`,
  );
  process.exit(1);
}
const program = join(OUT, programName(process.platform, process.arch));
copyFileSync(process.execPath, program);
chmodSync(program, 0o755);
execFileSync(
  process.execPath,
  [
    require.resolve("postject/dist/cli.js"),
    program,
    "NODE_SEA_BLOB",
    blob,
    "--sentinel-fuse",
    SEA_FUSE,
  ],
  { stdio: "inherit" },
);
console.log(`Built ${relative(process.cwd(), program)}`);
