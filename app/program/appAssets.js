import { extname } from "node:path";
import { getAsset } from "node:sea";

// Assets of the program that hold the built app's files start with this, followed by the path of
// the file in the built app.
export const APP_ASSET_PREFIX = "app/";

/**
 * Request handler that serves the built app's files from the program's own assets
 *
 * The page itself is served for /. A path the program has no asset for goes on to the next
 * handler.
 *
 * @param {(key: string) => ArrayBuffer} [readAsset] Reads an asset of the program, throwing when
 * there is none
 * @returns {Function}
 */
export function appAssets(readAsset = getAsset) {
  return (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const path = req.path === "/" ? "/index.html" : req.path;
    let asset;
    try {
      asset = readAsset(
        `${APP_ASSET_PREFIX}${decodeURIComponent(path.slice(1))}`,
      );
    } catch {
      return next();
    }
    res.type(extname(path));
    res.send(Buffer.from(asset));
  };
}
