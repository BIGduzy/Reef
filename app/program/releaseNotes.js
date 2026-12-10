/**
 * Number of the pull request a merge commit title names, such as 12 for 0.2.0 (#12) or for Merge
 * pull request #12 from dev
 *
 * @param {string} title Title of the merge commit
 * @returns {number|null}
 */
export function pullRequestOf(title) {
  const number =
    /\(#(\d+)\)$/.exec(title)?.[1] ??
    /^Merge pull request #(\d+)/.exec(title)?.[1];
  return number ? Number(number) : null;
}

/**
 * Release notes, the commits since the previous release with a link to the pull request that made
 * the release
 *
 * The first release has no earlier one to compare with, so its notes say it is the first.
 *
 * @param {Object} release
 * @param {string|null} release.previousTag Tag of the previous release, or null for the first
 * @param {string[]} release.commits Titles of the commits since the previous release, newest first,
 * without merge commits
 * @param {number|null} release.pullRequest Pull request that made the release (if known)
 * @returns {string}
 */
export function releaseNotes({ previousTag, commits, pullRequest }) {
  const changes = previousTag
    ? [
        `Changes since ${previousTag}`,
        "",
        ...(commits.length > 0
          ? commits.map((title) => `* ${title}`)
          : ["* No changes"]),
      ]
    : ["First release of Reef."];
  const source = pullRequest ? ["", `Released from #${pullRequest}.`] : [];
  return [...changes, ...source, ""].join("\n");
}
