import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { programFile } from "./programName.js";

/**
 * Path the reef-tala program is built to, in a clone of Reef
 */
export const BUILT_TALA = fileURLToPath(
  new URL(
    `../../tala/bin/${programFile("reef-tala", process.platform)}`,
    import.meta.url,
  ),
);

/**
 * Path of the licenses of the code in the reef-tala program, written when it is built
 */
export const TALA_NOTICES = fileURLToPath(
  new URL("../../tala/bin/NOTICES.txt", import.meta.url),
);

/**
 * Finds the reef-tala program of a clone of Reef
 *
 * @returns {(() => string)|null} Null when it isn't built
 */
export function builtTalaPath() {
  return existsSync(BUILT_TALA) ? () => BUILT_TALA : null;
}
