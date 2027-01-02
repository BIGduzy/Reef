import { realpathSync } from "node:fs";
import { lstat } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import express from "express";
import { readDiagramFiles } from "./readDiagramFiles.js";
import {
  checkedPath,
  fileTransactions,
  FileRequestError,
  projectId,
} from "./writeDiagramFiles.js";
import { watchDiagramFiles } from "./watchDiagramFiles.js";

/**
 * Path of a directory as shown to the user, with the home directory written as ~
 *
 * @param {string} dir Absolute path of the directory
 * @returns {string}
 */
function displayPath(dir) {
  const home = homedir();
  return dir === home || dir.startsWith(`${home}/`)
    ? `~${dir.slice(home.length)}`
    : dir;
}

/**
 * Absolute path of a folder as the user typed it, where ~ is the home directory and a relative
 * path starts from another folder
 *
 * @param {string} typed Path as typed, such as ~/notes, ../docs or /work/docs
 * @param {string} from Folder a relative path starts from
 * @returns {string}
 */
export function typedFolderPath(typed, from) {
  const path = typed.trim();
  if (path === "~") return homedir();
  if (path.startsWith("~/") || path.startsWith("~\\"))
    return join(homedir(), path.slice(2));
  return resolve(from, path);
}

function canonicalFolder(path) {
  try {
    return realpathSync(path);
  } catch {
    return path; // snapshot will report the unavailable folder.
  }
}

/**
 * Whether a path is a folder that exists
 *
 * @param {string} path Absolute path
 * @returns {Promise<boolean>}
 */
async function isFolder(path) {
  try {
    return (await lstat(path)).isDirectory();
  } catch {
    return false;
  }
}

/** Restricts the local server to the current loopback origin
 * @param {Object} request HTTP request
 * @param {Object} response HTTP response
 * @param {Function} next Continues a trusted request
 * @returns {void}
 */
export function localRequest(request, response, next) {
  const { host, origin } = request.headers;
  if (
    !/^(127\.0\.0\.1|localhost|\[::1\])(:[0-9]+)?$/.test(host) ||
    Number(host.match(/:(\d+)$/)?.[1] ?? 80) !== request.socket.localPort ||
    (origin && origin !== "http://" + host) ||
    request.headers["sec-fetch-site"] === "cross-site"
  )
    return response.status(403).json({ error: "Local requests only" });
  response.set("Cache-Control", "no-store");
  next();
}

/** Serves one authorized workspace and serializes its reads, saves and recovery
 * @param {Object} options
 * @param {string} options.workingDir Absolute working directory
 * @param {string} [options.storage] Private recovery directory
 * @param {Object} [options.bridge] Trusted child process (if any)
 * @returns {Object} Express router
 */
export function projectApi({ workingDir, bridge, storage }) {
  if (!bridge) workingDir = canonicalFolder(workingDir);
  const router = express.Router();
  router.use(localRequest, express.json({ limit: "32mb" }));
  const extensions = bridge?.sources.extensions ?? [".mmd"];
  const listeners = new Map();
  let subscription;
  let queue = Promise.resolve();
  let transactions;
  let known = {};
  let descriptors;
  const run = (task) => {
    const result = queue.then(task);
    queue = result.catch(() => {});
    return result;
  };
  const handle = (task) => async (request, response) => {
    try {
      response.json((await run(() => task(request.body ?? {}, request))) ?? {});
    } catch (error) {
      response.status(error.status ?? 500).json({ error: error.message });
    }
  };
  const authorize = async (entries) => {
    for (const { path } of entries)
      await checkedPath(workingDir, path, extensions);
    if (bridge) {
      const paths = entries.map((e) => e.path);
      const { refused } = await bridge.call("authorize", { paths });
      if (refused) throw new FileRequestError(403, refused);
    }
  };
  async function snapshot() {
    if (!(await isFolder(workingDir)))
      throw new Error("Expected a regular directory");
    if (!transactions) {
      const initial = fileTransactions(workingDir, extensions, { storage });
      await initial.recover(authorize);
      transactions = initial;
    }
    const files = await readDiagramFiles(workingDir, extensions);
    const map = Object.fromEntries(
      files.map(({ path, source }) => [path, source]),
    );
    return {
      path: displayPath(workingDir),
      project: projectId(workingDir),
      files,
      ...(bridge && {
        documents: await bridge.call("documents", { files: map }),
      }),
    };
  }

  function send(change, except) {
    for (const [response, client] of listeners) {
      if (except && client === except) continue;
      response.write("data: " + JSON.stringify(change) + "\n\n");
    }
  }
  async function refresh(except, saved = []) {
    const project = await snapshot();
    const next = Object.fromEntries(
      project.files.map(({ path, source }) => [path, source]),
    );
    const paths = new Set([...Object.keys(known), ...Object.keys(next)]);
    const changed = [...paths].filter((path) => known[path] !== next[path]);
    const ownWrite = (path) =>
      saved.some(
        (entry) => entry.path === path && entry.text === (next[path] ?? null),
      );
    known = next;
    if (bridge) {
      const updated = JSON.stringify(project.documents);
      if (changed.length || descriptors !== updated)
        send(
          { kind: "snapshot", project },
          changed.every(ownWrite) ? except : null,
        );
      descriptors = updated;
    } else
      for (const path of changed)
        send(
          next[path] === undefined
            ? { kind: "removed", path }
            : { kind: "changed", path, source: next[path] },
          ownWrite(path) ? except : null,
        );
    return project;
  }

  const watch = () =>
    watchDiagramFiles(
      workingDir,
      () => {
        run(() => refresh()).catch((error) =>
          send({ kind: "error", message: error.message }),
        );
      },
      { extensions, folderEvents: !!bridge },
    );
  router.get(
    "/api/project",
    handle(() => snapshot()),
  );
  router.post(
    "/api/project",
    handle(async ({ path }) => {
      if (bridge)
        throw new FileRequestError(
          403,
          "This session has a fixed working directory",
        );
      const dir = canonicalFolder(typedFolderPath(path ?? "", workingDir));
      if (!(await isFolder(dir)))
        throw new FileRequestError(404, path + " isn't a folder");
      if (subscription) await (await subscription)();
      workingDir = dir;
      known = {};
      transactions = null;
      subscription = listeners.size ? watch() : null;
      await subscription;
      const project = await snapshot();
      known = Object.fromEntries(
        project.files.map(({ path, source }) => [path, source]),
      );
      send({ kind: "folder", project });
      return project;
    }),
  );

  if (bridge)
    router.post(
      "/api/bridge",
      handle(async ({ method, params }) => {
        if (
          !["views", "graph", "validate", "edit", "diff", "apply"].includes(
            method,
          )
        )
          throw new FileRequestError(400, "Unknown document request");
        return bridge.call(method, params);
      }),
    );

  const save = async ({ expected, changes, project }, request) => {
    if (project !== projectId(workingDir))
      throw new FileRequestError(412, "The working directory changed");
    if (
      !expected ||
      !Array.isArray(changes) ||
      !changes.length ||
      new Set(changes.map((c) => c.path)).size !== changes.length ||
      changes.some((c) => c.text !== null && typeof c.text !== "string")
    )
      throw new FileRequestError(
        400,
        "Expected source changes and the previous revision",
      );
    await authorize(changes);
    const current = await snapshot();
    const disk = Object.fromEntries(
      current.files.map(({ path, source }) => [path, source]),
    );
    const checked = bridge
      ? new Set([...Object.keys(disk), ...Object.keys(expected)])
      : new Set(changes.map((c) => c.path));
    for (const path of checked)
      if (expected[path] !== disk[path])
        throw new FileRequestError(409, "The files changed on disk");
    const entries = changes.map(({ path, text }) => ({
      path,
      text,
      before: disk[path] ?? null,
    }));
    if (bridge) {
      const files = { ...disk };
      for (const { path, text } of entries) {
        if (text === null) delete files[path];
        else files[path] = text;
      }
      const errors = (await bridge.call("validate", { files })).filter(
        (d) => d.severity !== "warning",
      );
      if (errors.length)
        throw new FileRequestError(
          422,
          errors.map((e) => e.message).join("\n"),
        );
      const latest = await snapshot();
      if (JSON.stringify(latest.files) !== JSON.stringify(current.files))
        throw new FileRequestError(409, "Sources changed during validation");
    }
    await transactions.write(entries, authorize);
    await refresh(request.get("X-Reef-Client"), entries);
  };
  router.put("/api/files", handle(save));
  // File management in the standalone editor uses the same revision checks.
  const standalone = (task) =>
    handle(async (body, request) => {
      if (bridge)
        throw new FileRequestError(403, "Use the document file service");
      return task(body, request);
    });
  const single = async ({ path, source, expected, project }, request) => {
    await checkedPath(workingDir, path, extensions);
    if (source !== null && typeof source !== "string")
      throw new FileRequestError(400, "Missing source");
    if (expected === undefined)
      throw new FileRequestError(428, "Missing expected revision");
    return save(
      {
        project,
        expected: expected === null ? {} : { [path]: expected },
        changes: [{ path, text: source }],
      },
      request,
    );
  };
  router.put("/api/diagram", standalone(single));
  router.post(
    "/api/diagram",
    standalone(async ({ path, source, project }, request) => {
      try {
        await single({ path, source, expected: null, project }, request);
      } catch (error) {
        if (error.status === 409)
          throw new FileRequestError(409, path + " already exists");
        throw error;
      }
    }),
  );
  router.delete(
    "/api/diagram",
    standalone((body, request) => single({ ...body, source: null }, request)),
  );
  router.post(
    "/api/diagram/rename",
    standalone(async ({ from, to, expected, project }, request) => {
      if (typeof expected !== "string")
        throw new FileRequestError(428, "Missing expected revision");
      await save(
        {
          project,
          expected: { [from]: expected },
          changes: [
            { path: to, text: expected },
            { path: from, text: null },
          ],
        },
        request,
      );
    }),
  );

  router.get("/api/changes", (request, response) => {
    response.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    request.on("close", () =>
      run(async () => {
        listeners.delete(response);
        if (!listeners.size && subscription) {
          const stop = subscription;
          subscription = null;
          await (
            await stop
          )();
        }
      }),
    );
    run(async () => {
      subscription ??= watch();
      await subscription;
      const project = await refresh();
      listeners.set(response, request.query.client);
      response.write(": watching\n\n");
      // A reconnect or a write while the first page loaded must not leave a gap.
      if (request.query.client)
        response.write(
          "data: " + JSON.stringify({ kind: "snapshot", project }) + "\n\n",
        );
    }).catch((error) => {
      response.end(
        "data: " +
          JSON.stringify({ kind: "error", message: error.message }) +
          "\n\n",
      );
    });
  });
  return router;
}
