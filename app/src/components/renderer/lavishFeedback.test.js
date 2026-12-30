// @vitest-environment node
import { JSDOM } from "jsdom";
import { expect, it, vi } from "vitest";
import { renderDiagram } from "./renderDiagram";

const flow = `---
title: A flow
---
flowchart LR
  subgraph team[Team]
    a[Draft] -->|publish| b[Published]
    a -->|retry| b
  end`;

async function review(source, second = false) {
  const page = await renderDiagram(source, "first", {
    feedbackSource: "docs/a.mmd",
  });
  const other = second
    ? await renderDiagram(source, "second", { feedbackSource: "docs/b.mmd" })
    : "";
  const queuePrompt = vi.fn();
  const { window } = new JSDOM(page + other, {
    runScripts: "dangerously",
    beforeParse(window) {
      window.lavish = { queuePrompt };
      // jsdom has the open attribute but doesn't implement modal dialogs.
      window.HTMLDialogElement.prototype.showModal = function () {
        this.open = true;
      };
      window.HTMLDialogElement.prototype.close = function () {
        this.open = false;
      };
    },
  });
  await new Promise((resolve) =>
    window.addEventListener("load", resolve, { once: true }),
  );
  const root = window.document.getElementById(second ? "second" : "first");
  const dialog = root.querySelector("dialog");
  const input = dialog.querySelector("textarea");
  const [cancel, queue] = dialog.querySelectorAll("button");
  const click = (selector) =>
    root
      .querySelector(selector)
      .dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  const submit = () => {
    input.value = " Make this clearer ";
    input.dispatchEvent(new window.Event("input"));
    queue.click();
    return queuePrompt.mock.lastCall[1];
  };
  return { root, click, dialog, cancel, queue, queuePrompt, submit };
}

it("only queues the chosen element of the right diagram on explicit submission", async () => {
  const { click, dialog, queuePrompt, queue, cancel, submit, root } =
    await review(flow, true);
  click('[data-node-id="a"] .graph-node-label');
  expect(dialog.open).toBe(true);
  expect(queue.disabled).toBe(true);
  cancel.click();
  expect(queuePrompt).not.toHaveBeenCalled();
  click('[data-node-id="b"] .graph-node-label');
  const { target, element } = submit();
  expect(queuePrompt).toHaveBeenCalledTimes(1);
  expect(queuePrompt.mock.lastCall[0]).toBe("Make this clearer");
  expect(element).toBe(root.querySelector('[data-node-id="b"]'));
  expect(target).toEqual({
    type: "reef",
    diagram: "docs/b.mmd",
    layout: "dagre",
    kind: "node",
    id: "b",
    label: "Published",
  });
  expect(dialog.open).toBe(false);
  click(".subgraph-title");
  expect(submit().target).toMatchObject({
    kind: "subgraph",
    id: "team",
    label: "Team",
  });
  click(".diagram-title");
  expect(submit().target).toMatchObject({ kind: "title", label: "A flow" });
  click("input");
  expect(root.querySelector("[data-reef-kind][data-lavish-action]")).toBeNull();
  click(".graph-node-label");
  expect(dialog.open).toBe(false);
});

it("resolves arrow hit areas and labels to the precise parallel edge", async () => {
  const { click, submit } = await review(flow);
  click('g[data-label="retry"] .reef-edge-hit');
  const { element, target } = submit();
  expect(element.classList.contains("relation-edge")).toBe(true);
  expect(target).toMatchObject({
    kind: "edge",
    source: "a",
    target: "b",
    relation: "arrow",
    label: "retry",
  });
  click('div[data-label="retry"] .relation-edge-label');
  expect(submit().target).toEqual({ ...target, part: "label" });
  click('g[data-label="publish"] .relation-edge');
  expect(submit().target.id).not.toBe(target.id);
});

it("includes class members and the correct multiplicity end", async () => {
  const { click, submit } = await review(
    'classDiagram\n class Order {\n +int id\n +pay()\n }\n Order "1" *-- "1..*" Item : includes',
  );
  click('[data-part="methods"] .class-box-member');
  expect(submit().target).toMatchObject({
    kind: "node",
    id: "Order",
    part: "methods",
    member: "+pay()",
    memberIndex: 0,
  });
  click('[data-end="target"]');
  expect(submit().target).toMatchObject({
    kind: "edge",
    target: "Order",
    part: "multiplicity",
    end: "target",
    value: "1",
  });
});

it("keeps the plain drawing usable without Lavish and treats labels and paths as text", async () => {
  const html = await renderDiagram(
    'flowchart TD\n A["#60;script#62;bad()#60;/script#62;"]',
    "safe",
    { feedbackSource: "</script><script>bad()</script>.mmd" },
  );
  const { window } = new JSDOM(html, { runScripts: "dangerously" });
  await new Promise((resolve) =>
    window.addEventListener("load", resolve, { once: true }),
  );
  expect(window.document.querySelectorAll("script")).toHaveLength(1);
  expect(window.document.querySelector(".reef-feedback-bar").hidden).toBe(true);
  expect(
    window.document
      .querySelector("[data-reef-kind]")
      .hasAttribute("data-lavish-action"),
  ).toBe(false);
});
