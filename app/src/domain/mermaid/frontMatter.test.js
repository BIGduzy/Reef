// @vitest-environment node
import { describe, expect, it } from "vitest";
import { frontMatterLines, readFrontMatter } from "./frontMatter";

describe("front matter", () => {
  it("reads nested keys and quoted values, a # inside quotes included", () => {
    expect(
      readFrontMatter(`---
title: Plans
config:
  layout: tidy-tree  # a comment
  themeCSS: '.a { fill: #5c1a3b } it''s'
  mindmap:
    padding: 10
---
mindmap
`),
    ).toEqual({
      title: "Plans",
      config: {
        layout: "tidy-tree",
        themeCSS: ".a { fill: #5c1a3b } it's",
        mindmap: { padding: 10 },
      },
    });
  });

  it("reads nothing it can't read the same way, such as lists", () => {
    expect(readFrontMatter("---\nconfig:\n  - a\n---\nmindmap\n")).toBe(null);
    expect(readFrontMatter("mindmap\n")).toEqual({});
  });

  it("writes what it reads back the same, without empty keys", () => {
    const frontMatter = {
      title: "Plans",
      config: { themeCSS: ".a { fill: #5c1a3b }", empty: {}, theme: "base" },
    };
    const lines = frontMatterLines(frontMatter);
    expect(lines).toEqual([
      "title: Plans",
      "config:",
      "  themeCSS: '.a { fill: #5c1a3b }'",
      "  theme: base",
    ]);
    expect(readFrontMatter(`---\n${lines.join("\n")}\n---\n`)).toEqual({
      title: "Plans",
      config: { themeCSS: ".a { fill: #5c1a3b }", theme: "base" },
    });
  });
});
