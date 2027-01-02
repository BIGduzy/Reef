import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

/** Starts the trusted JSON line bridge named on the command line
 * @param {Object} options Editor startup options
 * @param {string} options.bridge Absolute path to a trusted Node program
 * @param {string} [options.bridgeNode] Node executable for a packaged editor
 * @param {string} options.dir Authorized working directory
 * @param {string} [options.bridgeConfig] Optional configuration path
 * @returns {Promise<Object>} The source policy and a request function
 */
export async function startBridge({ bridge, bridgeNode, dir, bridgeConfig }) {
  const child = spawn(
    bridgeNode ?? process.execPath,
    [bridge, dir, ...(bridgeConfig ? [bridgeConfig] : [])],
    { stdio: ["pipe", "pipe", "inherit"] },
  );
  const requests = new Map();
  let next = 0;
  let failure;
  function failed(error) {
    failure = error;
    for (const request of requests.values()) request.reject(error);
    requests.clear();
    child.kill();
  }
  child.on("error", failed);
  child.stdin.on("error", failed);
  child.on("exit", () =>
    failed(new Error("The document bridge stopped. Restart the editor.")),
  );
  createInterface({ input: child.stdout }).on("line", (line) => {
    try {
      const { id, result, error } = JSON.parse(line);
      const request = requests.get(id);
      if (!request) throw new Error("Unexpected bridge response");
      requests.delete(id);
      if (error)
        request.reject(Object.assign(new Error(error), { status: 422 }));
      else request.resolve(result);
    } catch (error) {
      failed(error);
    }
  });
  const call = (method, params = {}) =>
    new Promise((resolve, reject) => {
      if (failure) return reject(failure);
      const id = ++next;
      requests.set(id, { resolve, reject });
      child.stdin.write(JSON.stringify({ id, method, params }) + "\n");
    });
  try {
    return { call, sources: await call("sources"), close: () => child.kill() };
  } catch (error) {
    failed(error);
    throw error;
  }
}
