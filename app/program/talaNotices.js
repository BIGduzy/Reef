import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Files of a Go module that hold its license or the notices it has to come with.
const LICENSE_FILE =
  /^(license|licence|copying|notice|patents|third_party_notices)(\.(txt|md))?$/i;
const LINE = "=".repeat(80);

/**
 * Text with the licenses of all the code that goes into the reef-tala program
 *
 * Tells where the source code of D2 is, which its license asks for, followed by the license files
 * of Go and of every module the program is built from. Throws when one of them has no license.
 *
 * @param {string} folder Folder of the reef-tala program's source code
 * @returns {string}
 */
export function talaNotices(folder) {
  const go = (...args) =>
    execFileSync("go", args, { cwd: folder, encoding: "utf8" });
  const listed = go(
    "list",
    "-deps",
    "-f",
    "{{with .Module}}{{if not .Main}}{{.Path}}\t{{.Version}}\t{{.Dir}}{{end}}{{end}}",
    ".",
  );
  const modules = [...new Set(listed.split(/\r?\n/).filter(Boolean))]
    .sort()
    .map((line) => line.split("\t"));
  const [, d2Version] = modules.find(([path]) => path.endsWith("/d2lang/d2"));
  const [root, goVersion] = go("env", "GOROOT", "GOVERSION").split(/\r?\n/);
  const parts = [["Go", goVersion, root], ...modules].map(
    ([path, version, dir]) => {
      const files = readdirSync(dir).filter((name) => LICENSE_FILE.test(name));
      if (files.length === 0) throw new Error(`${path} has no license file`);
      const texts = files.map((name) => readFileSync(join(dir, name), "utf8"));
      return `${LINE}\n${path} ${version}\n${LINE}\n\n${texts.join("\n\n")}`;
    },
  );
  return `Reef lays diagrams out with TALA, which is part of D2. D2 is licensed under the Mozilla Public
License 2.0 and is used unchanged. Its source code is at
https://github.com/d2lang/d2/tree/${d2Version}

These are the licenses of D2 and of the other code that is built into Reef along with it.

${parts.join("\n\n")}\n`;
}
