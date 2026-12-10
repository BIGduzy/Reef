// @parcel/watcher for the single-file program, which holds the watcher's native part as an asset.
// Node can only load a native part from a file, so it is written to the temp folder first, once
// for each version of it.
const { createHash } = require("node:crypto");
const { existsSync, mkdirSync, renameSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { getAsset } = require("node:sea");
const { createWrapper } = require("@parcel/watcher/wrapper.js");

// Asset of the program that holds the watcher's native part.
const WATCHER_ASSET = "watcher.node";

/**
 * Native part of the watcher, loaded from the program's asset
 *
 * @returns {Object}
 */
function loadBinding() {
  const data = Buffer.from(getAsset(WATCHER_ASSET));
  const hash = createHash("sha256").update(data).digest("hex").slice(0, 16);
  const dir = join(tmpdir(), `reef-${hash}`);
  const file = join(dir, WATCHER_ASSET);
  if (!existsSync(file)) {
    mkdirSync(dir, { recursive: true });
    // Written next to it first, so another reef starting at the same time never loads half a file.
    const partial = `${file}.${process.pid}`;
    writeFileSync(partial, data);
    renameSync(partial, file);
  }
  const addon = { exports: {} };
  process.dlopen(addon, file);
  return addon.exports;
}

const wrapper = createWrapper(loadBinding());
exports.writeSnapshot = wrapper.writeSnapshot;
exports.getEventsSince = wrapper.getEventsSince;
exports.subscribe = wrapper.subscribe;
exports.unsubscribe = wrapper.unsubscribe;
exports.WATCHER_ASSET = WATCHER_ASSET;
