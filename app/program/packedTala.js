import { getRawAsset } from "node:sea";
import { assetFile } from "./assetFile.cjs";
import { programFile } from "./programName.js";

// Name of the asset of the program that holds the reef-tala program.
export const TALA_ASSET = programFile("reef-tala", process.platform);

/**
 * Finds the reef-tala program inside the single-file reef program
 *
 * It is written to disk the first time it is needed.
 *
 * @returns {(() => string)|null} Null when the program was built without it
 */
export function packedTalaPath() {
  try {
    getRawAsset(TALA_ASSET);
  } catch {
    return null;
  }
  let path = null;
  return () => (path ??= assetFile(TALA_ASSET));
}
