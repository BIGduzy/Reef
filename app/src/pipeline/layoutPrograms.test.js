// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useConfigStore } from "../stores/configStore";
import { useDiagramStore } from "../stores/diagramStore";
import { heldTala } from "../test/standInTala";
import {
  findLayoutPrograms,
  runLayoutProgram,
  serverPrograms,
  setLayoutPrograms,
} from "./layoutPrograms";

const graphOf = (id) => ({
  nodes: [{ id, width: 10, height: 10 }],
  groups: [],
  edges: [],
});
const running = () => useDiagramStore.getState().runningLayouts;

let tala;

beforeEach(() => {
  tala = heldTala();
  setLayoutPrograms(tala.programs);
});

afterEach(() => {
  setLayoutPrograms(serverPrograms);
  useConfigStore.setState({ layoutPrograms: [] });
});

describe("layout engines outside the browser", () => {
  it("can be used when the server has them, and not when it doesn't answer", async () => {
    await findLayoutPrograms();
    expect(useConfigStore.getState().layoutPrograms).toEqual(["tala"]);
    setLayoutPrograms({ engines: () => Promise.reject(new Error("offline")) });
    await findLayoutPrograms();
    expect(useConfigStore.getState().layoutPrograms).toEqual([]);
  });

  it("count as running until they finish or fail", async () => {
    const first = runLayoutProgram("tala", graphOf("a"));
    const second = runLayoutProgram("tala", graphOf("b"));
    expect(running()).toBe(2);
    tala.runs[0].finish();
    await first;
    expect(running()).toBe(1);
    tala.runs[1].fail("no");
    await expect(second).rejects.toThrow("no");
    expect(running()).toBe(0);
  });

  it("lay the same graph out once, and try again after a failure", async () => {
    const failed = runLayoutProgram("tala", graphOf("a"));
    tala.runs[0].fail("no");
    await expect(failed).rejects.toThrow("no");
    const again = runLayoutProgram("tala", graphOf("a"));
    tala.runs[1].finish();
    const first = await again;
    expect(await runLayoutProgram("tala", graphOf("a"))).toBe(first);
    expect(tala.runs).toHaveLength(2);
  });

  it("don't start for a run that was given up", async () => {
    await expect(
      runLayoutProgram("tala", graphOf("a"), { signal: AbortSignal.abort() }),
    ).rejects.toThrow();
    expect(tala.runs).toHaveLength(0);
  });
});
