# Releasing Reef

A release is a pull request into the `release` branch. GitHub checks the pull request, and merging it publishes the release. The release holds the reef program for Linux x64, Linux arm64 and Windows x64, the install scripts and their checksums.

Any pull request into `release` works the same way. Usually it comes from `dev`. A fix that can't wait for `dev` comes from its own branch off `release`.

## Making a release

1. Raise the version in `app/package.json`, on the branch you release from.

   ```sh
   cd app
   npm version minor --no-git-tag-version   # or patch for fixes, major for breaking changes
   ```

   `--no-git-tag-version` keeps npm from making a tag. The release makes the tag itself.
2. Open a pull request into `release`. Its title is the new version, such as `0.2.0`, or the new version with the number of the pull request, such as `0.2.0 (#12)`.
3. Wait for the checks. They fail with a message that says what to change when
   - the version isn't higher than the one on `release`, or is released already
   - the title isn't the version, or names another pull request
   - the tests, the lint or the layer check fail
   - the program doesn't build, start, serve the app or watch files on one of the platforms

   The checks run on the result of merging the pull request, so they also catch problems that only show up after the merge. Changing only the title checks the version again, not the code.
4. Merge it with a merge commit. GitHub titles the merge commit with the version and the number of the pull request, such as `0.2.0 (#12)`.

After the merge GitHub builds and checks the program on each platform again, tags the merge commit with the version, such as `v0.2.0`, and publishes the release. Its notes list the commits between the previous release and this one, without merge commits, and link to the pull request. The first release has no earlier one, so its notes say it is the first. A merge whose version is released already publishes nothing, and so does a push that no merged pull request made, such as creating the `release` branch.

A merge commit keeps the commits it brings in, so the next pull request into `release` only shows what is new. The commits come in through the merge commit's second parent, so following only the first parent shows one commit per release.

```sh
git log --first-parent release
```

GitHub's own list of the commits on `release` shows every commit, because it has no such view. The releases page and the tags show one entry per release.

A pull request from `dev` brings nothing `dev` doesn't have already. A pull request from another branch, such as a fix made for the release only, brings commits `dev` doesn't have, so after that release `release` is merged back into `dev`. When the merge has a conflict, or `dev` doesn't accept pushes from GitHub Actions, a pull request into `dev` is opened instead. Merge that one with a merge commit too.

## Setting up once

These settings live on GitHub and only need to be made once.

1. Make the `release` branch from `dev`.

   ```sh
   git push origin dev:release
   ```

2. In Settings, General, Pull Requests, allow merge commits and set their default commit message to "Pull request title". GitHub then titles a merge commit with the title of the pull request and its number, such as `0.2.0 (#12)`.
3. In Settings, Actions, General, Workflow permissions, allow GitHub Actions to create and approve pull requests. This lets the release open a pull request into `dev` when it can't merge a fix into it itself.
4. In Settings, Rules, add a ruleset for the `release` branch that
   - requires a pull request before merging, with merge as the only allowed merge method
   - requires these status checks to pass
     - `version`
     - `test`
     - `program / program (ubuntu-latest)`
     - `program / program (ubuntu-24.04-arm)`
     - `program / program (windows-latest)`
   - blocks force pushes

   GitHub only enforces rulesets on a private repository with a paid plan. On a free private repository the checks still run and show when they fail, but they don't block the merge, so wait for them.

## Where it lives

| File | What it does |
| --- | --- |
| `.github/workflows/release-check.yml` | Checks a pull request into `release` |
| `.github/workflows/release.yml` | Publishes the release after a merge into `release`, and merges it back into `dev` |
| `.github/workflows/program.yml` | Builds and checks the program on each platform, for both of the above |
| `app/program/releaseRules.js` | The rules for the version and title |
| `app/program/releaseNotes.js` | The release notes from the commits since the previous release |
| `app/program/buildProgram.js` | Builds the program for the platform it runs on, with `npm run build:program` |
| `app/program/checkProgram.js` | Checks that the built program starts, serves the app and watches files |
| `install.sh`, `install.ps1` | Install the program from the latest release |
