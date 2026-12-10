// A version is three numbers, such as 1.4.2.
const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

/**
 * Numbers of a version, or null for text that isn't a version
 *
 * @param {string} text Version as written, such as 1.4.2
 * @returns {number[]|null}
 */
export function versionNumbers(text) {
  const match = VERSION.exec(text ?? "");
  return match ? match.slice(1).map(Number) : null;
}

/**
 * Whether a version comes after another one
 *
 * @param {string} version Version to compare
 * @param {string} than Version it should come after
 * @returns {boolean}
 */
export function isNewerVersion(version, than) {
  const a = versionNumbers(version);
  const b = versionNumbers(than) ?? [0, 0, 0];
  if (!a) return false;
  const i = a.findIndex((n, index) => n !== b[index]);
  return i !== -1 && a[i] > b[i];
}

/**
 * What stops a pull request into the release branch from becoming a release
 *
 * The version in app/package.json must come after the one on the release branch and must not be
 * released yet. The title must be that version, such as 0.2.0, or the version with the number of
 * the pull request, such as 0.2.0 (#12). GitHub titles the merge commit 0.2.0 (#12) either way.
 *
 * @param {Object} pullRequest
 * @param {string} pullRequest.version Version in the pull request
 * @param {string} pullRequest.releasedVersion Version on the release branch
 * @param {string[]} pullRequest.tags Tags the repository has
 * @param {string} pullRequest.title Title of the pull request
 * @param {number} pullRequest.number Number of the pull request
 * @returns {string[]} Each problem as a sentence, none when the pull request can be released
 */
export function releaseProblems({
  version,
  releasedVersion,
  tags,
  title,
  number,
}) {
  const tag = `v${version}`;
  const problems = [];
  if (!versionNumbers(version))
    problems.push(
      `The version in app/package.json is ${version}, which isn't three numbers such as 1.4.2.`,
    );
  else if (!isNewerVersion(version, releasedVersion))
    problems.push(
      `The version in app/package.json is ${version}, which doesn't come after ${releasedVersion} on the release branch. Raise it in app with npm version patch --no-git-tag-version, or minor or major.`,
    );
  else if (tags.includes(tag))
    problems.push(
      `${tag} is released already. Raise the version in app/package.json.`,
    );
  const titles = [version, `${version} (#${number})`];
  if (!titles.includes(title.trim()))
    problems.push(
      `The title is "${title}", it has to be ${version} or ${version} (#${number}).`,
    );
  return problems;
}
