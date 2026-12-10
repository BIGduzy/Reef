// Checks a pull request into the release branch, on GitHub. Reads the pull request's title from
// PR_TITLE, its number from PR_NUMBER and the release branch from BASE_REF, and fails with each
// problem releaseProblems finds.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { releaseProblems } from "./releaseRules.js";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" });

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);
const { version: releasedVersion } = JSON.parse(
  git("show", `origin/${process.env.BASE_REF}:app/package.json`),
);
const problems = releaseProblems({
  version,
  releasedVersion,
  tags: git("tag", "--list").split("\n").filter(Boolean),
  title: process.env.PR_TITLE ?? "",
  number: Number(process.env.PR_NUMBER),
});

for (const problem of problems) console.log(`::error::${problem}`);
if (problems.length > 0) process.exit(1);
console.log(`Ready to release v${version}, after ${releasedVersion}.`);
