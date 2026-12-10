// Checks a pull request into the release branch, on GitHub. Reads the pull request's title from
// PR_TITLE and its number from PR_NUMBER, and fails with each problem releaseProblems finds. When
// the pull request can be released, its version and tag go to the step's outputs.
import { appendFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import {
  latestVersion,
  releaseProblems,
  titleVersion,
} from "./releaseRules.js";

const title = process.env.PR_TITLE ?? "";
const number = Number(process.env.PR_NUMBER);
const tags = execFileSync("git", ["tag", "--list"], { encoding: "utf8" })
  .split("\n")
  .filter(Boolean);
const problems = releaseProblems({ title, number, tags });

for (const problem of problems) console.log(`::error::${problem}`);
if (problems.length > 0) process.exit(1);

const version = titleVersion(title, number);
const latest = latestVersion(tags);
if (process.env.GITHUB_OUTPUT)
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `version=${version}\ntag=v${version}\n`,
  );
console.log(
  `Ready to release v${version}${latest ? `, after ${latest}` : ""}.`,
);
