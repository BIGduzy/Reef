import { describe, expect, it } from "vitest";
import {
  isNewerVersion,
  latestRelease,
  nextVersion,
  releaseTitles,
  releaseVersion,
  TITLE_COMMENT_MARK,
  titleComment,
} from "./releaseRules.js";

describe("comparing versions", () => {
  it("compares each number in turn", () => {
    expect(isNewerVersion("0.1.0", "0.0.9")).toBe(true);
    expect(isNewerVersion("1.0.0", "0.9.9")).toBe(true);
    expect(isNewerVersion("0.10.0", "0.9.0")).toBe(true);
    expect(isNewerVersion("0.1.0", "0.1.0")).toBe(false);
    expect(isNewerVersion("0.1.0", "0.2.0")).toBe(false);
  });

  it("puts a release candidate before the release it leads to", () => {
    expect(isNewerVersion("0.2.0", "0.2.0-rc.2")).toBe(true);
    expect(isNewerVersion("0.2.0-rc.2", "0.2.0-rc.1")).toBe(true);
    expect(isNewerVersion("0.2.0-rc.1", "0.2.0")).toBe(false);
    expect(isNewerVersion("0.2.0-rc.1", "0.1.3")).toBe(true);
  });

  it("doesn't take text that isn't a version", () => {
    expect(isNewerVersion("1.0", "0.1.0")).toBe(false);
    expect(isNewerVersion("1.0.0-beta", "0.1.0")).toBe(false);
    expect(isNewerVersion("0.1.0", null)).toBe(true);
  });
});

describe("release kinds", () => {
  const tags = ["v0.1.2", "v0.1.3", "v0.2.0-rc.1", "other"];

  it("finds the latest release, leaving out release candidates", () => {
    expect(latestRelease(tags)).toBe("0.1.3");
    expect(latestRelease([])).toBe(null);
  });

  it("raises one number of the latest release", () => {
    expect(nextVersion("major", false, tags)).toBe("1.0.0");
    expect(nextVersion("minor", false, tags)).toBe("0.2.0");
    expect(nextVersion("patch", false, tags)).toBe("0.1.4");
    expect(nextVersion("minor", false, [])).toBe("0.1.0");
  });

  it("counts the release candidates of the version a kind makes", () => {
    expect(nextVersion("minor", true, tags)).toBe("0.2.0-rc.2");
    expect(nextVersion("major", true, tags)).toBe("1.0.0-rc.1");
  });

  it("lists every title with the version it makes", () => {
    expect(releaseTitles(tags).map(({ title }) => title)).toEqual([
      "major",
      "minor",
      "patch",
      "major rc",
      "minor rc",
      "patch rc",
    ]);
  });
});

describe("pull requests into the release branch", () => {
  const tags = ["v0.1.0", "v0.1.1"];
  const versionOf = (title) => releaseVersion({ title, number: 12, tags });

  it("takes the version a release kind makes", () => {
    expect(versionOf("minor")).toEqual({ version: "0.2.0" });
    expect(versionOf("Patch RC")).toEqual({ version: "0.1.2-rc.1" });
  });

  it("takes a version, with or without the pull request", () => {
    expect(versionOf("0.2.0")).toEqual({ version: "0.2.0" });
    expect(versionOf("0.2.0 (#12)")).toEqual({ version: "0.2.0" });
    expect(versionOf("0.2.0-rc.1 (#12)")).toEqual({ version: "0.2.0-rc.1" });
  });

  it("refuses a title that isn't a release kind or a version", () => {
    expect(versionOf("Dev")).toEqual({
      problem: `The title "Dev" isn't a release kind or a version.`,
    });
  });

  it("refuses a title that names another pull request", () => {
    expect(versionOf("0.2.0 (#3)")).toEqual({
      problem: "The title names pull request #3, but this is #12.",
    });
  });

  it("refuses a version that is released already or comes before the latest release", () => {
    expect(versionOf("0.1.1")).toEqual({
      problem: "0.1.1 doesn't come after 0.1.1, the latest release.",
    });
    expect(
      releaseVersion({
        title: "0.2.0-rc.1",
        number: 12,
        tags: ["v0.2.0-rc.1"],
      }),
    ).toEqual({ problem: "0.2.0-rc.1 is released already." });
  });
});

describe("the comment on a title that can't be released", () => {
  it("tells the problem and the version each title makes", () => {
    const comment = titleComment(
      'The title "Dev" isn\'t a release kind or a version.',
      ["v0.1.3"],
    );
    expect(comment.startsWith(TITLE_COMMENT_MARK)).toBe(true);
    expect(comment).toContain(
      'The title "Dev" isn\'t a release kind or a version.',
    );
    expect(comment).toContain("| `minor` | 0.2.0 |");
    expect(comment).toContain("| `patch rc` | 0.1.4-rc.1 |");
  });
});
