import { describe, expect, it } from "vitest";
import { isNewerVersion, releaseProblems } from "./releaseRules.js";

describe("comparing versions", () => {
  it("compares each number in turn", () => {
    expect(isNewerVersion("0.1.0", "0.0.9")).toBe(true);
    expect(isNewerVersion("1.0.0", "0.9.9")).toBe(true);
    expect(isNewerVersion("0.10.0", "0.9.0")).toBe(true);
    expect(isNewerVersion("0.1.0", "0.1.0")).toBe(false);
    expect(isNewerVersion("0.1.0", "0.2.0")).toBe(false);
  });

  it("doesn't take text that isn't a version", () => {
    expect(isNewerVersion("1.0", "0.1.0")).toBe(false);
    expect(isNewerVersion("1.0.0-beta", "0.1.0")).toBe(false);
  });
});

describe("pull requests into the release branch", () => {
  const ready = {
    version: "0.2.0",
    releasedVersion: "0.1.0",
    tags: ["v0.1.0"],
    title: "0.2.0",
    number: 12,
  };

  it("finds nothing wrong with a raised version and its title, with or without the pull request", () => {
    expect(releaseProblems(ready)).toEqual([]);
    expect(releaseProblems({ ...ready, title: "0.2.0 (#12)" })).toEqual([]);
  });

  it("refuses a version that wasn't raised", () => {
    expect(
      releaseProblems({ ...ready, version: "0.1.0", title: "0.1.0" }),
    ).toEqual([expect.stringContaining("doesn't come after 0.1.0")]);
  });

  it("refuses a version that is released already", () => {
    expect(releaseProblems({ ...ready, tags: ["v0.1.0", "v0.2.0"] })).toEqual([
      "v0.2.0 is released already. Raise the version in app/package.json.",
    ]);
  });

  it("refuses a title that isn't the version, or names another pull request", () => {
    expect(releaseProblems({ ...ready, title: "Release" })).toEqual([
      'The title is "Release", it has to be 0.2.0 or 0.2.0 (#12).',
    ]);
    expect(releaseProblems({ ...ready, title: "0.2.0 (#3)" })).toHaveLength(1);
  });
});
