// Each fragment owns its controls. Lavish loads its SDK after the artifact's HTML.
((root) => {
  function enableFeedback() {
    if (!window.lavish?.queuePrompt) return;
    const bar = root.querySelector(".reef-feedback-bar");
    const toggle = bar.querySelector("input");
    const status = bar.querySelector("[role=status]");
    const dialog = root.querySelector(".reef-feedback");
    const comment = dialog.querySelector("textarea");
    const [cancel, queue] = dialog.querySelectorAll("button");
    const items = root.querySelectorAll("[data-reef-kind]");
    let selection;

    function describe(item, clicked) {
      const {
        reefKind: kind,
        nodeId,
        subgraphId,
        edgeId,
        label,
        source,
        target,
        relation,
      } = item.dataset;
      const context = {
        type: "reef",
        diagram: root.dataset.diagram,
        layout: root.dataset.layout,
        kind,
        id: nodeId ?? subgraphId ?? edgeId ?? "diagram-title",
        ...(label !== undefined && { label }),
        ...(kind === "edge" && { source, target, relation }),
      };
      const part = clicked.closest("[data-part]");
      const member = clicked.closest(".class-box-member");
      if (part) context.part = part.dataset.part;
      if (part && member) {
        context.member = member.textContent;
        context.memberIndex = Array.from(part.children).indexOf(member);
      }
      if (clicked.closest(".relation-edge-label")) context.part = "label";
      if (clicked.dataset.end) {
        context.part = "multiplicity";
        context.end = clicked.dataset.end;
        context.value = clicked.textContent;
      }
      return context;
    }

    function nameOf(context) {
      if (context.kind === "edge")
        return `${context.source} → ${context.target}${context.label ? " · " + context.label : ""}`;
      const name = context.label?.replace(/\n/g, " · ") || context.id;
      return context.member ? `${name} · ${context.member}` : name;
    }

    function setMode() {
      status.textContent = toggle.checked
        ? "Pick a node or arrow"
        : "Use Lavish to annotate text or elements";
      for (const item of items) {
        // Leave ordinary Lavish annotations in charge when diagram feedback is off.
        item.toggleAttribute("data-lavish-action", toggle.checked);
        if (toggle.checked) {
          item.setAttribute("role", "button");
          item.setAttribute("tabindex", "0");
          item.setAttribute(
            "aria-label",
            `Comment on ${nameOf(describe(item, item))}`,
          );
        } else {
          item.removeAttribute("role");
          item.removeAttribute("tabindex");
          item.removeAttribute("aria-label");
        }
      }
    }

    function open(event) {
      if (!toggle.checked || dialog.open) return;
      const item = event.target.closest("[data-reef-kind]");
      if (!item) return;
      event.preventDefault();
      const target = describe(item, event.target);
      const text = nameOf(target);
      // The visible path has a stable id even if the click landed on the wider hit area.
      const element =
        item.querySelector(".relation-edge") ??
        (target.part ? event.target : item);
      selection = {
        element,
        target,
        tag: "reef-" + target.kind,
        text,
        queueKey: "",
      };
      dialog.querySelector(".reef-feedback-kind").textContent =
        target.kind + " · " + target.diagram;
      dialog.querySelector(".reef-feedback-name").textContent = text;
      dialog.querySelector("pre").textContent = JSON.stringify(target, null, 2);
      dialog.querySelector("details").open = false;
      comment.value = "";
      queue.disabled = true;
      dialog.showModal();
      comment.focus();
    }

    toggle.addEventListener("change", setMode);
    root.addEventListener("click", open);
    root.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") open(event);
    });
    comment.addEventListener("input", () => {
      queue.disabled = !comment.value.trim();
    });
    cancel.addEventListener("click", () => dialog.close());
    queue.addEventListener("click", () => {
      const message = comment.value.trim();
      if (!message || !dialog.open) return;
      window.lavish.queuePrompt(message, selection);
      status.textContent = "Queued in Lavish · Send to Agent when ready";
      dialog.close();
    });
    setMode();
    bar.hidden = false;
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", enableFeedback, {
      once: true,
    });
  else enableFeedback();
})(document.currentScript.closest(".reef-diagram"));
