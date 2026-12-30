// @parcel/watcher for the single-file program, which holds the watcher's native part as an asset.
// Node can only load a native part from a file, so it is written to disk first.
const { createWrapper } = require("@parcel/watcher/wrapper.js");
const { assetFile } = require("./assetFile.cjs");

// Asset of the program that holds the watcher's native part.
const WATCHER_ASSET = "watcher.node";

/**
 * Native part of the watcher, loaded from the program's asset
 *
 * @returns {Object}
 */
function loadBinding() {
  const addon = { exports: {} };
  process.dlopen(addon, assetFile(WATCHER_ASSET));
  return addon.exports;
}

const wrapper = createWrapper(loadBinding());
exports.writeSnapshot = wrapper.writeSnapshot;
exports.getEventsSince = wrapper.getEventsSince;
exports.subscribe = wrapper.subscribe;
exports.unsubscribe = wrapper.unsubscribe;
exports.WATCHER_ASSET = WATCHER_ASSET;
