// Files the single-file program holds as assets and needs on disk, such as its native parts.
const { createHash } = require("node:crypto");
const {
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { getAsset } = require("node:sea");

const hashOf = (data) => createHash("sha256").update(data).digest("hex");

/**
 * Whether a file exists and holds the data with a hash
 *
 * @param {string} file Path of the file
 * @param {string} hash Hash of the data
 * @returns {boolean}
 */
function holds(file, hash) {
  try {
    return hashOf(readFileSync(file)) === hash;
  } catch {
    return false;
  }
}

/**
 * Path of a file with an asset of the program
 *
 * The asset is written to the temp folder first, once for each version of it. A file that is there
 * already is only used when it holds the asset.
 *
 * @param {string} asset Name of the asset, which becomes the name of the file
 * @returns {string}
 */
exports.assetFile = function assetFile(asset) {
  const data = Buffer.from(getAsset(asset));
  const hash = hashOf(data);
  const dir = join(tmpdir(), `reef-${hash.slice(0, 16)}`);
  const file = join(dir, asset);
  if (holds(file, hash)) return file;
  mkdirSync(dir, { recursive: true });
  // Written next to it first, so another reef starting at the same time never uses half a file.
  const partial = `${file}.${process.pid}`;
  writeFileSync(partial, data, { mode: 0o755 });
  renameSync(partial, file);
  return file;
};
