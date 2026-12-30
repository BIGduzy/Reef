# Releasing Reef

A release is a pull request into the `release` branch. GitHub checks the pull request, and merging it publishes the release. The release holds a zip for each of Linux x64, Linux arm64 and Windows x64, with the reef program, its install script, the Reef skill for agents, the license and the notices of the code TALA brings, and a `checksums.txt` for the zips. The install scripts install the program from the unzipped folder and download nothing.

Any pull request into `release` works the same way. Usually it comes from `dev`. A fix that can't wait for `dev` comes from its own branch off `release`.

## Making a release

1. Open a pull request into `release`. Its title says which release it makes. The title is the only place the version is set.

   | Title | Makes, after 0.1.3 |
   | --- | --- |
   | `patch` | 0.1.4, for fixes |
   | `minor` | 0.2.0, for new features |
   | `major` | 1.0.0, for breaking changes |
   | `patch rc`, `minor rc` or `major rc` | A release candidate of that version, such as 0.2.0-rc.1, then 0.2.0-rc.2 |
   | A version, such as `0.2.0` | That version |

2. Wait for the checks. The first check renames the pull request to its version, such as `0.2.0`. A title that can't be released gets a comment that says why and lists the titles that work. Rename the pull request and the checks run again. The comment goes away once the title is right.

   Once the title is right, the tests, the lint and the layer check run, and the program is built and checked on each platform. The checks run on the result of merging the pull request, so they also catch problems that only show up after the merge.
3. Merge it with a merge commit. GitHub titles the merge commit with the title of the pull request and its number, such as `0.2.0 (#12)`. The number isn't in the title of the pull request, so it doesn't appear twice.

After the merge GitHub builds and checks the program on each platform again, tags the merge commit with the version from the title, such as `0.2.0`, and publishes the release. Tags and releases are named with the bare SemVer version, without a `v`. The version is built into the program, which shows it in the status bar, at start and with `reef --version`. A release candidate is published as a pre-release, which the install scripts skip unless `REEF_VERSION` names it. The notes list the commits between the previous release and this one, without merge commits, and link to the pull request. A release that isn't a candidate lists everything since the previous one that isn't, so its notes include the changes of its release candidates. The first release has no earlier one, so its notes say it is the first. A push that no merged pull request made, such as creating the `release` branch, publishes nothing.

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
| `app/program/checkProgram.js` | Checks that the built program starts, serves the app, watches files and lays a graph out with TALA |
| `app/program/buildTala.js` | Builds `tala`, the program that lays diagrams out with TALA, and gathers the licenses of its code, with `npm run build:tala`. A release always has it |
| `install.sh`, `install.ps1` | Install the program from the unzipped release |
| `skills/reef/SKILL.md` | The skill that teaches agents to work with Reef, packed into every zip |
