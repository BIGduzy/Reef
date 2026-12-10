import { describe, expect, it } from "vitest";
import {
  isNewerVersion,
  latestVersion,
  releaseProblems,
  titleVersion,
} from "./releaseRules.js";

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
  const ready = { title: "0.2.0", number: 12, tags: ["v0.1.0", "v0.1.1"] };

  it("takes the version from the title, with or without the pull request", () => {
    expect(titleVersion("0.2.0", 12)).toBe("0.2.0");
    expect(titleVersion("0.2.0 (#12)", 12)).toBe("0.2.0");
    expect(titleVersion("0.2.0 (#3)", 12)).toBe(null);
    expect(titleVersion("Release 0.2.0", 12)).toBe(null);
  });

  it("finds the latest release among the tags", () => {
    expect(latestVersion(["v0.10.0", "v0.9.1", "other"])).toBe("0.10.0");
    expect(latestVersion([])).toBe(null);
  });

  it("finds nothing wrong with a title that comes after the latest release", () => {
    expect(releaseProblems(ready)).toEqual([]);
    expect(releaseProblems({ ...ready, title: "0.2.0 (#12)" })).toEqual([]);
    expect(releaseProblems({ ...ready, tags: [] })).toEqual([]);
  });

  it("refuses a title that isn't a version", () => {
    expect(releaseProblems({ ...ready, title: "Release" })).toEqual([
      'The title is "Release", it has to be the version to release, such as 0.2.0 or 0.2.0 (#12).',
    ]);
  });

  it("refuses a version that is released already or comes before the latest release", () => {
    expect(releaseProblems({ ...ready, title: "0.1.1" })).toEqual([
      "0.1.1 doesn't come after 0.1.1, the latest release.",
    ]);
    expect(releaseProblems({ ...ready, title: "0.1.0" })).toHaveLength(1);
  });
});
