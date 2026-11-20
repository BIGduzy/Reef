import { access, mkdir, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";

/**
 * Error for a request the server refuses, with the HTTP status to respond with
 */
export class FileRequestError extends Error {
  /**
   * @param {number} status HTTP status to respond with
   * @param {string} message Why the request is refused
   */
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * Absolute path of a diagram file in the working directory
 *
 * Refuses a path outside the working directory and a file that isn't a diagram file.
 *
 * @param {string} dir Working directory
 * @param {string} path Path of the diagram file, relative to the working directory
 * @returns {string}
 */
export function diagramFilePath(dir, path) {
  const file = resolve(dir, String(path ?? ""));
  const inside = relative(dir, file);
  if (
    !inside ||
    inside === ".." ||
    inside.startsWith(`..${sep}`) ||
    isAbsolute(inside)
  ) {
    throw new FileRequestError(400, `${path} is outside the working directory`);
  }
  if (!file.endsWith(".mmd")) {
    throw new FileRequestError(400, `${path} is not a diagram file`);
  }
  return file;
}

/**
 * Text to write, refused when it isn't text
 *
 * @param {*} text Text sent with the request
 * @returns {string}
 */
function diagramText(text) {
  if (typeof text !== "string") {
    throw new FileRequestError(400, "The diagram text is missing");
  }
  return text;
}

/**
 * Whether a file exists
 *
 * @param {string} file Absolute path of the file
 * @returns {Promise<boolean>}
 */
async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/**
 * Writes the text of a diagram file, replacing what it held
 *
 * The text is written to a temporary file first and then moved over the diagram file, so the file
 * never holds half a write.
 *
 * @param {string} dir Working directory
 * @param {string} path Path of the diagram file, relative to the working directory
 * @param {string} text Text to write
 * @returns {Promise<void>}
 */
export async function writeDiagramFile(dir, path, text) {
  const file = diagramFilePath(dir, path);
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, diagramText(text));
  await rename(temporary, file);
}

/**
 * Creates a diagram file with a text
 *
 * Directories that don't exist yet are created. Refuses a file that already exists.
 *
 * @param {string} dir Working directory
 * @param {string} path Path of the diagram file, relative to the working directory
 * @param {string} text Text of the new file
 * @returns {Promise<void>}
 */
export async function createDiagramFile(dir, path, text) {
  const file = diagramFilePath(dir, path);
  await mkdir(dirname(file), { recursive: true });
  try {
    await writeFile(file, diagramText(text), { flag: "wx" });
  } catch (error) {
    if (error.code === "EEXIST") {
      throw new FileRequestError(409, `${path} already exists`);
    }
    throw error;
  }
}

/**
 * Renames a diagram file, and moves it to another directory (if any)
 *
 * Directories that don't exist yet are created. Refuses a new path that is already taken and an
 * old file that doesn't exist.
 *
 * @param {string} dir Working directory
 * @param {string} from Path of the diagram file, relative to the working directory
 * @param {string} to New path of the diagram file, relative to the working directory
 * @returns {Promise<void>}
 */
export async function renameDiagramFile(dir, from, to) {
  const fromFile = diagramFilePath(dir, from);
  const toFile = diagramFilePath(dir, to);
  if (!(await exists(fromFile))) {
    throw new FileRequestError(404, `${from} doesn't exist`);
  }
  if (await exists(toFile)) {
    throw new FileRequestError(409, `${to} already exists`);
  }
  await mkdir(dirname(toFile), { recursive: true });
  await rename(fromFile, toFile);
}

/**
 * Deletes a diagram file
 *
 * Refuses a file that doesn't exist.
 *
 * @param {string} dir Working directory
 * @param {string} path Path of the diagram file, relative to the working directory
 * @returns {Promise<void>}
 */
export async function deleteDiagramFile(dir, path) {
  const file = diagramFilePath(dir, path);
  if (!(await exists(file))) {
    throw new FileRequestError(404, `${path} doesn't exist`);
  }
  await unlink(file);
}
