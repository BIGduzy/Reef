import { EditorView } from "@codemirror/view";
import { act, fireEvent, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import {
  applyEdit,
  commitSource,
  doubleClick,
  renderApp,
  useDiagramStore,
} from "../harness";

it("drills through a document, inspects a linked card, and returns without editing", async () => {
  const id = "workspace";
  const source = { "model.txt": "original" };
  const views = ["Map", "Hosting", "Components"].map((id) => ({
    id,
    title: id,
  }));
  const bridge = {
    views: async () => views,
    validate: async () => [],
    edit: vi.fn(),
    graph: async ({ view }) => ({
      type: "Model",
      graph: {
        view,
        primaryLink:
          view === "Hosting"
            ? { title: "Project source", url: "https://example.org/orders" }
            : { title: "Unsafe", url: "javascript:alert(1)" },
        c4Kind: "Model",
        direction: "TB",
        can: { stableIds: true },
        kinds: [],
        classDefs: [],
        nodes: [
          {
            id: "orders",
            label: "Orders",
            primaryLink: {
              title: "Project source",
              url: "https://example.org/orders",
            },
            type: "Container",
            kindName: "project",
            navigateTo: {
              Map: "Hosting",
              Hosting: "Components",
              Components: "retired",
            }[view],
            origin: { file: "model.txt", line: 1 },
          },
        ],
        edges: [],
        subgraphs: [],
      },
    }),
  };
  const document = {
    id,
    title: "Example",
    paths: Object.keys(source),
    readOnly: {},
    can: { views: true },
  };
  const store = useDiagramStore.getState();
  store.setProject(
    "/models",
    [{ path: id, source, state: { bridge, document, diskText: source } }],
    "test",
    { manage: false },
  );
  store.openDiagram(id);
  const app = renderApp();
  expect(app.queryByRole("link")).toBeNull();
  await act(async () => {
    await commitSource(id, source);
  });
  const picker = app.getByRole("combobox", { name: "View" });
  const button = (name) => app.getByRole("button", { name });
  const card = () =>
    app.container.querySelector('[data-id="orders"] .graph-node');
  const at = (view) => waitFor(() => expect(picker.value).toBe(view));
  expect(button("Back").disabled).toBe(true);
  expect(app.queryByRole("link")).toBeNull();
  fireEvent.click(button("Inspect Orders"));
  const link = () => app.getByRole("link", { name: "Project source" });
  expect(link().getAttribute("href")).toBe("https://example.org/orders");
  expect(link().getAttribute("rel")).toBe("noopener noreferrer");
  expect(
    app.container.querySelector(".graph-node-wrapper-selected"),
  ).toBeTruthy();
  doubleClick(card);
  expect(app.container.querySelector(".graph-node-label-input")).toBeTruthy();
  fireEvent.keyDown(app.container.querySelector(".graph-node-label-input"), {
    key: "Escape",
  });
  await at("Map");
  fireEvent.click(button("Orders · Open Hosting"));
  await at("Hosting");
  expect(link().getAttribute("href")).toBe("https://example.org/orders");
  fireEvent.click(card());
  await at("Components");
  expect(app.queryByRole("link")).toBeNull();
  expect(app.queryByTitle("Open retired")).toBeNull();
  fireEvent.click(button("Back"));
  await at("Hosting");
  fireEvent.click(card());
  await at("Components");
  fireEvent.click(button("Overview"));
  await at("Map");
  expect(button("Back").disabled).toBe(true);
  fireEvent.change(picker, { target: { value: "Components" } });
  await at("Components");
  fireEvent.click(button("Back"));
  await at("Map");
  expect(bridge.edit).not.toHaveBeenCalled();
  expect(useDiagramStore.getState().diagrams[id].text).toEqual(source);
});

it("shows only the active view's permissions and edits the chosen file in one shared draft", async () => {
  const id = "workspace";
  const source = {
    "view.txt": "Map",
    "local.txt": "Orders",
    "generated.txt": "Stock",
  };
  const document = {
    id,
    title: "Example",
    paths: Object.keys(source),
    readOnly: { "generated.txt": { reason: "Derived" } },
    can: { views: true, sourceFiles: true },
  };
  const bridge = {
    views: async () => [
      { id: "index", title: "Overview" },
      { id: "stock", title: "Stock" },
    ],
    validate: async ({ files }) =>
      files["local.txt"] === "broken" ? [{ message: "Invalid label" }] : [],
    edit: vi.fn(async () => ({ files: [] })),
    graph: async ({ files, view }) => ({
      type: "Model",
      graph: {
        view,
        c4Kind: "Model",
        direction: "TB",
        can: { stableIds: true, hide: view === "index" },
        kinds: [],
        classDefs: [],
        origin: {
          file: view === "index" ? "view.txt" : "generated.txt",
          line: 1,
        },
        legend: [
          { title: "Warehouse", style: { fill: "#eee", stroke: "#444" } },
        ],
        available: [{ id: "old", label: "Spare", hidden: true }],
        nodes: [
          {
            id: "orders",
            label: files["local.txt"],
            type: "Container",
            kindName: "app",
            origin: { file: "local.txt", line: 1 },
          },
        ],
        edges: [],
        subgraphs: [],
      },
    }),
  };
  const store = useDiagramStore.getState();
  store.setProject(
    "/models",
    [{ path: id, source, state: { bridge, document, diskText: source } }],
    "test",
    { manage: false },
  );
  store.openDiagram(id);
  await commitSource(id, source);
  const app = renderApp();
  const button = (name) => app.getByRole("button", { name });
  const editor = () =>
    EditorView.findFromDOM(app.container.querySelector(".cm-editor"));
  const file = () => app.getByLabelText("Source file");
  const type = (value) =>
    act(() =>
      editor().dispatch({
        changes: { from: 0, to: editor().state.doc.length, insert: value },
        userEvent: "input",
      }),
    );
  expect(app.queryByText("Read-only view")).toBeNull();
  fireEvent.click(button("Legend"));
  expect(app.getByText("Warehouse")).toBeTruthy();
  fireEvent.click(button("Show elements"));
  fireEvent.click(button(/Spare/));
  await waitFor(() =>
    expect(bridge.edit).toHaveBeenCalledWith(
      expect.objectContaining({ command: { kind: "showNode", node: "old" } }),
    ),
  );
  fireEvent.click(button("Fit to size"));
  fireEvent.click(button("Hide source"));
  expect(app.queryByLabelText("Source file")).toBeNull();
  fireEvent.click(button("Show source"));
  expect(file().value).toBe("view.txt");
  fireEvent.change(file(), { target: { value: "local.txt" } });
  await waitFor(() => expect(editor().state.readOnly).toBe(false));
  type("broken");
  await waitFor(() => expect(app.getByText(/Invalid label/)).toBeTruthy());
  expect(useDiagramStore.getState().diagrams[id].source).toEqual(source);
  const check = Promise.withResolvers();
  bridge.validate = vi.fn(() => check.promise);
  type("New orders");
  fireEvent.change(file(), { target: { value: "generated.txt" } });
  expect(editor().state.readOnly).toBe(true);
  await waitFor(() => expect(bridge.validate).toHaveBeenCalled());
  await applyEdit(id, { kind: "showNode", node: "old" });
  expect(bridge.edit).toHaveBeenCalledTimes(1);
  check.resolve([]);
  await waitFor(() =>
    expect(useDiagramStore.getState().diagrams[id].source).toEqual({
      ...source,
      "local.txt": "New orders",
    }),
  );
  fireEvent.change(app.getByLabelText("View"), { target: { value: "stock" } });
  await waitFor(() => expect(app.getByText("Read-only view")).toBeTruthy());
  expect(app.queryByText("Show elements")).toBeNull();
});
