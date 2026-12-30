import { startReef } from "../server/startReef.js";
import { appAssets } from "./appAssets.js";
import { packedTalaPath } from "./packedTala.js";

// Entry of the single-file reef program, which holds the built app as assets of its own.
startReef({
  args: process.argv.slice(2),
  serveApp: appAssets(),
  talaPath: packedTalaPath(),
});
