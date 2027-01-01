// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const CLI = fileURLToPath(new URL("../bin/reef.js", import.meta.url));

describe("reef export", () => {
  let cwd;
  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), "reef-export-"));
  });
  afterEach(() => rmSync(cwd, { recursive: true, force: true }));

  const run = (...args) =>
    spawnSync(process.execPath, [CLI, "export", ...args], {
      cwd,
      encoding: "utf8",
      timeout: 10000,
    });

  it("writes a standalone page and refreshes it from disk with the same diagram id", () => {
    const input = join(cwd, "A & B.mmd");
    const output = join(cwd, ".lavish", "page.html");
    const exportPage = (label) => {
      const source = `flowchart TD\n A --> B[${label}]`;
      writeFileSync(input, source);
      const result = run("A & B.mmd", "-o", ".lavish/page.html");
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toBe("");
      expect(readFileSync(input, "utf8")).toBe(source);
      const { document } = new JSDOM(readFileSync(output, "utf8")).window;
      expect(document.title).toBe("A & B");

      expect(document.querySelector("script, .mermaid, iframe")).toBeNull();
      const node = document.querySelector('[data-node-id="B"]');
      expect(node.querySelector(".graph-node-label").textContent).toBe(label);
      expect(node.id).toMatch(/^reef-A-B-.*-node-B$/);
      return node.id;
    };
    expect(exportPage("First")).toBe(exportPage("Second"));
  });

  it("keeps the editor's shapes, styles and annotation targets in a larger page", () => {
    const source = `---
title: A & B
---
flowchart LR
%% </div><script>bad()</script>
subgraph group[Choices]
 A["One & two<br/>three"]:::mermaid -.->|check| B{Ready?}
end
classDef mermaid fill:#7fd6ad,stroke:#1f9d7c`;
    const fragments = ["first.mmd", "second.mmd"].map((file) => {
      writeFileSync(join(cwd, file), source);
      const result = run(file, "--fragment", "--layout", "dagre");
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toMatch(/^<div/);
      expect(result.stdout).not.toContain("<html");
      return result.stdout;
    });
    const page = new JSDOM(fragments.join("\n")).window.document;
    expect(
      page.querySelector("script, .mermaid, .react-flow__handle, iframe"),
    ).toBeNull();
    const drawings = page.querySelectorAll(".reef-diagram");
    expect(drawings).toHaveLength(2);
    for (const drawing of drawings) {
      expect(drawing.dataset.layout).toBe("dagre");
      expect(drawing.id).toMatch(/-dagre$/);
      expect(drawing.querySelector("style").textContent).toContain(
        ".graph-node-diamond::before",
      );
      expect(drawing.querySelector(".diagram-title").textContent).toBe("A & B");
      expect(drawing.querySelector(".subgraph-title").textContent).toBe(
        "Choices",
      );
      const node = drawing.querySelector('[data-node-id="A"] .graph-node');
      expect(node.textContent).toBe("One & two\nthree");
      expect(node.style.getPropertyValue("--node-fill")).toBe("#7fd6ad");
      expect(drawing.querySelector(".graph-node-diamond").textContent).toBe(
        "Ready?",
      );
      expect(drawing.querySelector(".relation-edge-label").textContent).toBe(
        "check",
      );
      const path = drawing.querySelector("path.relation-dashed");
      expect(path.getAttribute("marker-end")).toBe(
        `url(#${drawing.id}-relation-arrow)`,
      );
      expect(
        drawing.querySelector(`marker#${drawing.id}-relation-arrow`),
      ).toBeTruthy();
    }
    const ids = [...page.querySelectorAll("[id]")].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("only identifies the source relative to the export directory in Lavish", () => {
    const dir = mkdtempSync(join(cwd, "diagrams-"));
    const input = join(dir, "A & B.mmd");
    writeFileSync(input, "flowchart TD\n A --> B");
    const result = run(input, "--lavish", "--fragment");
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).not.toContain(cwd);
    const page = new JSDOM(result.stdout).window.document;
    expect(page.querySelector(".reef-diagram").dataset.diagram).toMatch(
      /^diagrams-[^/]+\/A & B.mmd$/,
    );
    expect(page.querySelector("script").textContent).toContain(
      "window.lavish.queuePrompt",
    );
  });

  it("preserves the previous artifact if the requested layout cannot be used", () => {
    writeFileSync(join(cwd, "flow.mmd"), "flowchart TD\n A --> B");
    const output = join(cwd, "page.html");
    writeFileSync(output, "previous");
    const result = run("flow.mmd", "--layout", "radial", "-o", output);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("No radial layout for Flowchart");
    expect(readFileSync(output, "utf8")).toBe("previous");
  });

  it("fails on invalid Mermaid without replacing the previous artifact", () => {
    writeFileSync(join(cwd, "bad.mmd"), "flowchart TD\n A -->");
    const output = join(cwd, "page.html");
    writeFileSync(output, "previous");
    const result = run("bad.mmd", "--output", output);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("bad.mmd");
    expect(readFileSync(output, "utf8")).toBe("previous");
  });
});
