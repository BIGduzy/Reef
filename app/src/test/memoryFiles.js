/**
 * Diagram files kept in memory, with the same functions as the app's diagram files
 *
 * @param {{path: string, files: {path: string, source: string}[]}} project Working directory to start with
 * @returns {Object} The files, plus `contents` with the text of each file by path
 */
export function memoryFiles(project) {
  const contents = new Map(project.files.map((f) => [f.path, f.source]));
  const watchers = new Set();
  const refuse = (status, message) =>
    Promise.reject(Object.assign(new Error(message), { status }));
  return {
    contents,
    // Changes a file as if it was changed outside Reef, and tells the watchers.
    changeOutside: (change) => {
      if (change.kind === "removed") contents.delete(change.path);
      else contents.set(change.path, change.source);
      watchers.forEach((onChange) => onChange(change));
    },
    watch: (onChange) => {
      watchers.add(onChange);
      return () => watchers.delete(onChange);
    },
    read: async () => ({
      path: project.path,
      files: [...contents].map(([path, source]) => ({ path, source })),
    }),
    // Only the working directory itself is a folder in memory.
    open: async (path) =>
      path === project.path
        ? {
            path: project.path,
            files: [...contents].map(([file, source]) => ({
              path: file,
              source,
            })),
          }
        : refuse(404, `${path} isn't a folder`),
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
