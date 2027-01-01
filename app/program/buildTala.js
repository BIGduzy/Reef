// Builds the reef-tala program, which lays diagrams out with TALA, for the platform it runs on.
// The licenses
// of the code in it are written next to it. Without Go nothing is built and Reef works without TALA, unless REEF_REQUIRE_TALA is set.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BUILT_TALA, TALA_NOTICES } from "./builtTala.js";
import { talaNotices } from "./talaNotices.js";

const SOURCE = fileURLToPath(new URL("../../tala", import.meta.url));

const { error, status } = spawnSync(
  "go",
  ["build", "-trimpath", "-ldflags=-s -w", "-o", BUILT_TALA, "."],
  {
    cwd: SOURCE,
    env: { ...process.env, CGO_ENABLED: "0" },
    stdio: "inherit",
  },
);
if (error?.code === "ENOENT" && !process.env.REEF_REQUIRE_TALA) {
  console.warn(
    "Go isn't installed, so TALA isn't built. Reef works without it, with TALA disabled.",
  );
} else if (error || status !== 0) {
  console.error(`Couldn't build TALA. ${error?.message ?? ""}`);
  process.exit(1);
} else {
  writeFileSync(TALA_NOTICES, talaNotices(SOURCE));
}
