// A version is three numbers, such as 1.4.2, and a release candidate adds its number, such as
// 1.4.2-rc.1.
const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-rc\.(\d+))?$/;

// Release kinds a title can name, each raising one number of the latest release.
const KINDS = ["major", "minor", "patch"];

/**
 * Parts of a version, or null for text that isn't a version
 *
 * @param {string} text Version as written, such as 1.4.2 or 1.4.2-rc.1
 * @returns {{numbers: number[], candidate: number|null}|null}
 */
export function versionParts(text) {
  const match = VERSION.exec(text ?? "");
  if (!match) return null;
  return {
    numbers: match.slice(1, 4).map(Number),
    candidate: match[4] === undefined ? null : Number(match[4]),
  };
}

/**
 * Whether a version is a release candidate
 *
 * @param {string} version Version such as 1.4.2-rc.1
 * @returns {boolean}
 */
export function isCandidate(version) {
  return versionParts(version)?.candidate != null;
}

/**
 * Whether a version comes after another one, where a release candidate comes before the release
 * it leads to
 *
 * @param {string} version Version to compare
 * @param {string|null} than Version it should come after, none before the first release
 * @returns {boolean}
 */
export function isNewerVersion(version, than) {
  const a = versionParts(version);
  if (!a) return false;
  const b = versionParts(than);
  if (!b) return true;
  const i = a.numbers.findIndex((n, index) => n !== b.numbers[index]);
  if (i !== -1) return a.numbers[i] > b.numbers[i];
  if (a.candidate === null) return b.candidate !== null;
  return b.candidate !== null && a.candidate > b.candidate;
}

/**
 * Versions released, from tags such as v0.2.0 and v0.3.0-rc.1
 *
 * @param {string[]} tags Tags the repository has
 * @returns {string[]}
 */
function releasedVersions(tags) {
  return tags
    .map((tag) => tag.replace(/^v/, ""))
    .filter((version) => versionParts(version));
}

/**
 * Latest release that isn't a release candidate, or null before the first one
 *
 * @param {string[]} tags Tags the repository has
 * @returns {string|null}
 */
export function latestRelease(tags) {
  return releasedVersions(tags)
    .filter((version) => !isCandidate(version))
    .reduce(
      (latest, version) => (isNewerVersion(version, latest) ? version : latest),
      null,
    );
}

/**
 * Version a release kind makes, such as 0.2.0 for minor after 0.1.3, or 0.2.0-rc.2 for minor rc
 * when 0.2.0-rc.1 is released already
 *
 * @param {string} kind major, minor or patch
 * @param {boolean} isCandidateRelease Whether the release is a release candidate
 * @param {string[]} tags Tags the repository has
 * @returns {string}
 */
export function nextVersion(kind, isCandidateRelease, tags) {
  const [major, minor, patch] = versionParts(
    latestRelease(tags) ?? "0.0.0",
  ).numbers;
  const next = {
    major: `${major + 1}.0.0`,
    minor: `${major}.${minor + 1}.0`,
    patch: `${major}.${minor}.${patch + 1}`,
  }[kind];
  if (!isCandidateRelease) return next;
  const candidates = releasedVersions(tags)
    .filter((version) => version.startsWith(`${next}-rc.`))
    .map((version) => versionParts(version).candidate);
  return `${next}-rc.${Math.max(0, ...candidates) + 1}`;
}

/**
 * Titles a pull request into the release branch can have, each with the version it makes
 *
 * @param {string[]} tags Tags the repository has
 * @returns {{title: string, version: string}[]}
 */
export function releaseTitles(tags) {
  return [false, true].flatMap((isCandidateRelease) =>
    KINDS.map((kind) => ({
      title: isCandidateRelease ? `${kind} rc` : kind,
      version: nextVersion(kind, isCandidateRelease, tags),
    })),
  );
}

/**
 * Version a pull request into the release branch makes, from its title
 *
 * The title is a release kind, such as minor or minor rc, or a version, such as 0.2.0 or
 * 0.2.0-rc.1. It may end with the number of the pull request, such as 0.2.0 (#12). A version must
 * come after the latest release and must not be released already.
 *
 * @param {Object} pullRequest
 * @param {string} pullRequest.title Title of the pull request
 * @param {number} pullRequest.number Number of the pull request
 * @param {string[]} pullRequest.tags Tags the repository has
 * @returns {{version: string}|{problem: string}}
 */
export function releaseVersion({ title, number, tags }) {
  const match = /^(.*?)(?:\s*\(#(\d+)\))?$/.exec(title.trim());
  const name = match[1].trim().toLowerCase();
  if (match[2] !== undefined && Number(match[2]) !== number)
    return {
      problem: `The title names pull request #${match[2]}, but this is #${number}.`,
    };
  const kind = /^(major|minor|patch)( rc)?$/.exec(name);
  if (kind) return { version: nextVersion(kind[1], Boolean(kind[2]), tags) };
  if (!versionParts(name))
    return {
      problem: `The title "${title}" isn't a release kind or a version.`,
    };
  const latest = latestRelease(tags);
  if (!isNewerVersion(name, latest))
    return {
      problem: `${name} doesn't come after ${latest}, the latest release.`,
    };
  if (releasedVersions(tags).includes(name))
    return { problem: `${name} is released already.` };
  return { version: name };
}

// Marks the comment that explains the release titles, so a later check finds it again.
export const TITLE_COMMENT_MARK = "<!-- release-title -->";

/**
 * Comment that tells why a pull request can't be released yet and which titles it can have
 *
 * @param {string} problem Why the title can't be released
 * @param {string[]} tags Tags the repository has
 * @returns {string}
 */
export function titleComment(problem, tags) {
  return [
    TITLE_COMMENT_MARK,
    `This pull request can't be released yet. ${problem}`,
    "",
    "Rename it to the release it makes, and the check runs again.",
    "",
    "| Title | Release |",
    "| --- | --- |",
    ...releaseTitles(tags).map(
      ({ title, version }) => `| \`${title}\` | ${version} |`,
    ),
    "| A version, such as `0.2.0` or `0.2.0-rc.1` | That version |",
    "",
  ].join("\n");
}
