// Writes the release notes of a release commit to a file, on GitHub. Reads the release commit from
// RELEASE_SHA, its tag from TAG and, when GitHub knows it, the pull request that made it from PR_NUMBER. Without
// PR_NUMBER the pull request is read from the commit's title.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { pullRequestOf, releaseNotes } from "./releaseNotes.js";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const sha = process.env.RELEASE_SHA;
const [file] = process.argv.slice(2);

// The previous release is the latest one before the release branch took this commit. A release
// that isn't a release candidate looks past the release candidates before it, so its notes hold
// their changes too.
const isCandidate = (process.env.TAG ?? "").includes("-rc.");
let previousTag = null;
try {
  previousTag = git(
    "describe",
    "--tags",
    "--abbrev=0",
    "--match",
    "[0-9]*.[0-9]*.[0-9]*",
    ...(isCandidate ? [] : ["--exclude", "*-rc.*"]),
    `${sha}^1`,
  );
} catch {
  previousTag = null;
}
const commits = previousTag
  ? git("log", "--no-merges", "--format=%s", `${previousTag}..${sha}`)
      .split("\n")
      .filter(Boolean)
  : [];
const pullRequest =
  Number(process.env.PR_NUMBER) ||
  pullRequestOf(git("log", "-1", "--format=%s", sha));

writeFileSync(file, releaseNotes({ previousTag, commits, pullRequest }));
