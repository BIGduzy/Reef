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
 * Version a pull request title names, such as 0.2.0 for 0.2.0 or for 0.2.0 (#12), or null when the
 * title isn't a version or names another pull request
 *
 * @param {string} title Title of the pull request
 * @param {number} number Number of the pull request
 * @returns {string|null}
 */
export function titleVersion(title, number) {
  const match = /^(\d+\.\d+\.\d+)(?: \(#(\d+)\))?$/.exec(title.trim());
  if (!match) return null;
  return match[2] === undefined || Number(match[2]) === number
    ? match[1]
    : null;
}

/**
 * Latest version released, from tags such as v0.2.0, or null before the first release
 *
 * @param {string[]} tags Tags the repository has
 * @returns {string|null}
 */
export function latestVersion(tags) {
  return tags
    .map((tag) => tag.replace(/^v/, ""))
    .filter((version) => versionNumbers(version))
    .reduce(
      (latest, version) =>
        latest === null || isNewerVersion(version, latest) ? version : latest,
      null,
    );
}

/**
 * What stops a pull request into the release branch from becoming a release
 *
 * The title is the version, such as 0.2.0, or the version with the number of the pull request,
 * such as 0.2.0 (#12). It must come after the latest release.
 *
 * @param {Object} pullRequest
 * @param {string} pullRequest.title Title of the pull request
 * @param {number} pullRequest.number Number of the pull request
 * @param {string[]} pullRequest.tags Tags the repository has
 * @returns {string[]} Each problem as a sentence, none when the pull request can be released
 */
export function releaseProblems({ title, number, tags }) {
  const version = titleVersion(title, number);
  const latest = latestVersion(tags);
  if (!version)
    return [
      `The title is "${title}", it has to be the version to release, such as 0.2.0 or 0.2.0 (#${number}).`,
    ];
  if (latest && !isNewerVersion(version, latest))
    return [`${version} doesn't come after ${latest}, the latest release.`];
  return [];
}
