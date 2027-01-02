import { createHash, randomUUID } from "node:crypto";
import {
  access,
  constants,
  link,
  lstat,
  mkdir,
  open,
  readFile,
  rename,
  rm,
} from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";

/** A refusal that can be shown to the person editing the document */
export class FileRequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Identity of the folder for private recovery data
 * @param {string} dir Absolute directory
 * @returns {string}
 */
export function projectId(dir) {
  return createHash("sha256").update(resolve(dir)).digest("hex");
}

const missing = (error) => {
  if (error.code !== "ENOENT") throw error;
  return null;
};

const ignored = new Set(["dist", "build", "out", "coverage", "vendor"]);

/** Whether a relative name can be a source file
 * @param {string} path Forward slash path
 * @param {string[]} extensions Allowed suffixes
 * @returns {boolean}
 */
export function sourcePath(path, extensions) {
  const standalone = extensions.length === 1 && extensions[0] === ".mmd";
  return (
    typeof path === "string" &&
    !/[\\\0]/.test(path) &&
    ((standalone && process.platform !== "win32") || !path.includes(":")) &&
    path
      .split("/")
      .every(
        (part) =>
          part &&
          !part.startsWith(".") &&
          part !== "node_modules" &&
          (standalone || !ignored.has(part)),
      ) &&
    extensions.some((ext) => path.endsWith(ext))
  );
}

/** Checks each component before opening a file, including directories that already exist
 * @param {string} dir Absolute working directory
 * @param {string} path Relative file
 * @param {string[]} extensions Allowed suffixes
 * @param {boolean} [create] Create missing parents
 * @returns {Promise<string>}
 */
export async function checkedPath(dir, path, extensions, create = false) {
  if (!sourcePath(path, extensions))
    throw new FileRequestError(400, "Invalid source path");
  if (!(await lstat(dir)).isDirectory())
    throw new FileRequestError(403, "Expected a regular directory");
  let file = dir;
  for (const part of path.split("/")) {
    file = join(file, part);
    const parent = file !== join(dir, path);
    let status = await lstat(file).catch(missing);
    if (!status && parent && create) {
      await mkdir(file);
      status = await lstat(file);
    }
    if (status && (parent ? !status.isDirectory() : !status.isFile()))
      throw new FileRequestError(
        403,
        "Expected regular files and directories without symlinks",
      );
  }
  return file;
}

const read = (file) => readFile(file, "utf8").catch(missing);

async function durable(file, text, mode, preserve = false) {
  const handle = await open(file, "wx", mode);
  try {
    if (preserve) await handle.chmod(mode & 0o777);
    await handle.writeFile(text);
    await handle.sync();
  } finally {
    await handle.close();
  }
}

// A PID can be assigned to a different process after a crash or restart.
// On Linux, compare the kernel's process start ticks within the same boot.
const instance = randomUUID();
async function processIdentity(pid) {
  if (process.platform === "linux") {
    try {
      const stat = await readFile("/proc/" + pid + "/stat", "utf8");
      const ticks = stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19];
      const boot = await readFile("/proc/sys/kernel/random/boot_id", "utf8");
      return boot.trim() + ":" + ticks;
    } catch {
      // Restricted procfs. Fall back to the liveness check for other PIDs.
    }
  }
  return pid === process.pid ? instance : null;
}

// Bind mounts can report the same device but refuse cross-mount links.
// Probe with an empty file, never the private journal or source contents.
async function needsLocalStaging(folder, parent) {
  if ((await lstat(folder)).dev !== (await lstat(parent)).dev) return true;
  const name = ".reef-" + randomUUID() + ".probe";
  const probe = join(folder, name);
  await (await open(probe, "wx", 0o600)).close();
  try {
    await link(probe, join(parent, name));
    await rm(join(parent, name));
    return false;
  } catch (error) {
    if (error.code !== "EXDEV") throw error;
    return true;
  } finally {
    await rm(probe, { force: true });
  }
}

function stale() {
  return new FileRequestError(
    409,
    "The files changed on disk. Review their latest contents.",
  );
}

/**
 * Recoverable file transactions for a working directory
 *
 * The journal records both versions before any path changes. Move the old file aside
 * and verify it before installing its replacement with an exclusive link. Another
 * writer creating that path wins. Recovery only undoes our own replacements.
 *
 * @param {string} dir Absolute working directory
 * @param {string[]} extensions Allowed suffixes
 * @param {Object} [options]
 * @param {string} [options.storage] Private directory outside the project
 * @param {Function} [options.afterWrite] Called after each file has been installed
 * @returns {Object} Recovery and save operations for a serialized request queue
 */
export function fileTransactions(
  dir,
  extensions,
  { storage = join(homedir(), ".reef", "recovery"), afterWrite } = {},
) {
  if ((storage + sep).startsWith(dir + sep))
    storage = join(tmpdir(), "reef-" + projectId(homedir()), "recovery");
  const folder = join(storage, projectId(dir));
  const pending = join(folder, "pending.json");
  const filesFor = async ({ path, local }, id) => {
    const file = await checkedPath(dir, path, extensions);
    // Keep staging in the private folder where possible. Links and moves
    // must stay on the file's own volume when the workspace is on another disk.
    const parent = await lstat(dirname(file)).catch(missing);
    local ??= parent && parent.dev !== (await lstat(folder)).dev;
    const prefix = join(
      local ? dirname(file) : folder,
      ".reef-" + id + "-" + projectId(file),
    );
    return { file, old: prefix + ".old", staged: prefix + ".tmp" };
  };

  async function recover(authorize, failedId) {
    const saved = await read(pending);
    if (saved === null) return;
    const { id, entries, pid, identity } = JSON.parse(saved);
    // A second editor must not roll back a transaction still in progress.
    if (failedId !== id && Number.isSafeInteger(pid) && pid > 0) {
      try {
        process.kill(pid, 0);
        const current = await processIdentity(pid);
        if (!identity || !current || identity === current)
          throw new FileRequestError(
            409,
            "Another editor is saving this project",
          );
      } catch (error) {
        if (error.code !== "ESRCH") throw error;
      }
    }
    if (!/^[\da-f-]{36}$/.test(id)) throw new Error("Invalid recovery record");
    await authorize(entries);
    let interrupted = false;
    for (const entry of entries) {
      const { before, text } = entry;
      const { file, old, staged } = await filesFor(entry, id);
      const backup = await read(old);
      const current = await read(file);
      if (backup !== null || before === null) {
        const original = backup ?? before;
        // Only a link to our staged file can be removed automatically.
        const temporary = await lstat(staged).catch(missing);
        const installed = await lstat(file).catch(missing);
        if (
          temporary &&
          installed &&
          temporary.dev === installed.dev &&
          temporary.ino === installed.ino &&
          current === text
        )
          await rm(file);
        if (original !== null && (await read(file)) === null)
          await link(old, file);
        if ((await read(file)) !== original) {
          interrupted = true;
          if (backup !== null && backup !== before)
            await durable(
              join(folder, randomUUID() + ".backup"),
              backup,
              0o600,
            );
        }
      }
      await rm(staged, { force: true });
      await rm(old, { force: true });
    }
    if (interrupted) {
      const conflict = join(folder, id + ".conflict.json");
      await rename(pending, conflict);
      throw new FileRequestError(
        422,
        "Recovery preserved newer edits. Compare the saved versions in " +
          conflict,
      );
    }
    await rm(pending);
  }

  async function write(entries, authorize) {
    if (!entries.length) return;
    if ((folder + sep).startsWith(dir + sep))
      throw new FileRequestError(
        403,
        "Choose a project outside Reef recovery storage",
      );
    const id = randomUUID();
    await authorize(entries);
    for (const { path, before } of entries) {
      const file = await checkedPath(dir, path, extensions);
      if ((await read(file)) !== before) throw stale();
      // A writable parent directory alone is enough for rename to bypass
      // a read-only source. Check the original before staging any replacements.
      if (before !== null) {
        const mode = (await lstat(file)).mode;
        if (
          !(mode & 0o222) ||
          !(await access(file, constants.W_OK).then(
            () => true,
            () => false,
          ))
        )
          throw new FileRequestError(403, path + " is read-only");
      }
    }
    await mkdir(folder, { recursive: true, mode: 0o700 });
    const locations = new Map();
    const prepared = [];
    for (const entry of entries) {
      const parent = dirname(
        await checkedPath(dir, entry.path, extensions, true),
      );
      if (!locations.has(parent))
        locations.set(parent, await needsLocalStaging(folder, parent));
      prepared.push({ ...entry, local: locations.get(parent) });
    }
    entries = prepared;
    const record = join(folder, id + ".json");
    await durable(
      record,
      JSON.stringify({
        id,
        pid: process.pid,
        identity: await processIdentity(process.pid),
        entries,
      }),
      0o600,
    );
    try {
      await link(record, pending);
    } catch (error) {
      if (error.code === "EEXIST") throw stale();
      throw error;
    } finally {
      await rm(record, { force: true });
    }
    const cleanup = [];
    try {
      for (const entry of entries) {
        const { before, text } = entry;
        const { file, old, staged } = await filesFor(entry, id);
        cleanup.push(old, staged);
        const mode = (await lstat(file).catch(missing))?.mode;
        if (text !== null)
          await durable(staged, text, mode ?? 0o666, mode !== undefined);
        if (before !== null) {
          // Verify support for exclusive links on this volume before
          // moving an original out of the way.
          await link(file, old);
          await rm(old);
          await rename(file, old);
          if ((await read(old)) !== before) throw stale();
        }
        if (text !== null) await link(staged, file);
        await afterWrite?.(entry.path);
      }
      for (const entry of entries) {
        const { before, text } = entry;
        const { file, old } = await filesFor(entry, id);
        if (
          (await read(file)) !== text ||
          (before !== null && (await read(old)) !== before)
        )
          throw stale();
      }
      await rm(pending);
    } catch (error) {
      await recover(authorize, id);
      if (["EEXIST", "ENOENT"].includes(error.code)) throw stale();
      throw error;
    }
    await Promise.all(cleanup.map((file) => rm(file, { force: true })));
  }
  return { recover, write };
}
