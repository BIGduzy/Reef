import { describe, expect, it } from "vitest";
import { pullRequestOf, releaseNotes } from "./releaseNotes.js";

describe("pull request of a merge commit", () => {
  it("reads the number from the title GitHub gives the merge commit", () => {
    expect(pullRequestOf("0.2.0 (#12)")).toBe(12);
    expect(pullRequestOf("Merge pull request #12 from BIGduzy/dev")).toBe(12);
    expect(pullRequestOf("0.2.0")).toBe(null);
  });
});

describe("release notes", () => {
  it("lists the commits since the previous release and links the pull request", () => {
    expect(
      releaseNotes({
        previousTag: "v0.1.0",
        commits: [
          "Editor support for state diagrams (#15)",
          "Fixed the legend (#16)",
        ],
        pullRequest: 17,
      }),
    ).toBe(
      [
        "Changes since v0.1.0",
        "",
        "* Editor support for state diagrams (#15)",
        "* Fixed the legend (#16)",
        "",
        "Released from #17.",
        "",
      ].join("\n"),
    );
  });

  it("says the first release is the first", () => {
    expect(
      releaseNotes({ previousTag: null, commits: [], pullRequest: 1 }),
    ).toBe("First release of Reef.\n\nReleased from #1.\n");
  });
});
