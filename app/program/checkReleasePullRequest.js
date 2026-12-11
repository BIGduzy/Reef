// Finds the version a pull request into the release branch makes, on GitHub. Reads the pull
// request's title from PR_TITLE and its number from PR_NUMBER, and fails when the title can't be
// released. The version and whether it is a release candidate go to the step's outputs.
//
// With UPDATE_PULL_REQUEST set, the pull request is updated too. A title that can be released is
// renamed to the version, such as 0.2.0, and any comment about the title is removed. Otherwise a
// comment tells which titles work, and is kept up to date on later checks. The number of the pull
// request isn't put in the title, because GitHub adds it to the title of the merge commit itself.
import { appendFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import {
  isCandidate,
  releaseVersion,
  TITLE_COMMENT_MARK,
  titleComment,
} from "./releaseRules.js";

const title = process.env.PR_TITLE ?? "";
const number = Number(process.env.PR_NUMBER);
const repository = process.env.GITHUB_REPOSITORY;
const isUpdating = Boolean(process.env.UPDATE_PULL_REQUEST);

const run = (command, ...args) =>
  execFileSync(command, args, { encoding: "utf8" }).trim();
const tags = run("git", "tag", "--list").split("\n").filter(Boolean);
const result = releaseVersion({ title, tags });

if (isUpdating) {
  const comments = `repos/${repository}/issues/${number}/comments`;
  const commentId = run(
    "gh",
    "api",
    comments,
    "--paginate",
    "--jq",
    `.[] | select(.body | startswith("${TITLE_COMMENT_MARK}")) | .id`,
  ).split("\n")[0];
  if (result.problem) {
    const body = titleComment(result.problem, tags);
    if (commentId)
      run(
        "gh",
        "api",
        "-X",
        "PATCH",
        `repos/${repository}/issues/comments/${commentId}`,
        "-f",
        `body=${body}`,
      );
    else run("gh", "api", comments, "-f", `body=${body}`);
  } else {
    if (commentId)
      run(
        "gh",
        "api",
        "-X",
        "DELETE",
        `repos/${repository}/issues/comments/${commentId}`,
      );
    const releaseTitle = result.version;
    if (title !== releaseTitle)
      run(
        "gh",
        "pr",
        "edit",
        String(number),
        "--repo",
        repository,
        "--title",
        releaseTitle,
      );
  }
}

if (result.problem) {
  console.log(`::error::${result.problem}`);
  process.exit(1);
}
const { version } = result;
if (process.env.GITHUB_OUTPUT)
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `version=${version}\nprerelease=${isCandidate(version)}\n`,
  );
console.log(`Ready to release ${version}.`);
