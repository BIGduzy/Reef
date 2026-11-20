/**
 * Diagram files kept in memory, with the same functions as the app's diagram files
 *
 * @param {{path: string, files: {path: string, source: string}[]}} project Working directory to start with
 * @returns {Object} The files, plus `contents` with the text of each file by path
 */
export function memoryFiles(project) {
  const contents = new Map(project.files.map((f) => [f.path, f.source]));
  const refuse = (status, message) =>
    Promise.reject(Object.assign(new Error(message), { status }));
  return {
    contents,
    read: async () => ({
      path: project.path,
      files: [...contents].map(([path, source]) => ({ path, source })),
    }),
    write: async (path, source) => {
      contents.set(path, source);
    },
    create: async (path, source) => {
      if (contents.has(path)) return refuse(409, `${path} already exists`);
      contents.set(path, source);
    },
    remove: async (path) => {
      if (!contents.has(path)) return refuse(404, `${path} doesn't exist`);
      contents.delete(path);
    },
    rename: async (from, to) => {
      if (contents.has(to)) return refuse(409, `${to} already exists`);
      contents.set(to, contents.get(from));
      contents.delete(from);
    },
  };
}
