import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ProjectConfig } from "../shared/project";
import { hiddenProjects, setProjectHidden } from "./hidden-projects";
import { inTabOrder, saveTabOrder, saveVisibleTabOrder } from "./project-order";

let home = "";
vi.mock("./config", () => ({ readGlobalConfig: async () => ({}), resolveTaroHome: () => home }));

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "taro-hidden-"));
});

afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

describe("hidden projects", () => {
  it("hides nothing before anything is saved", async () => {
    expect([...(await hiddenProjects())]).toEqual([]);
  });

  it("keeps a hidden project hidden across reads, and shows it again", async () => {
    await setProjectHidden("notes-app", true);
    await setProjectHidden("shop", true);
    await setProjectHidden("shop", true);
    expect([...(await hiddenProjects())].sort()).toEqual(["notes-app", "shop"]);
    await setProjectHidden("notes-app", false);
    expect([...(await hiddenProjects())]).toEqual(["shop"]);
  });

  it("hides nothing when the file is damaged or reshaped", async () => {
    await writeFile(join(home, "hidden-projects.json"), "{not json", "utf8");
    expect((await hiddenProjects()).size).toBe(0);
    await writeFile(join(home, "hidden-projects.json"), '{"a":1}', "utf8");
    expect((await hiddenProjects()).size).toBe(0);
  });

  it("leaves a project's tab position alone while it is hidden", async () => {
    await saveTabOrder(["a", "b", "c"]);
    await setProjectHidden("b", true);
    const order = await inTabOrder(["a", "b", "c"].map((project) => ({ project }) as ProjectConfig));
    expect(order.map((entry) => entry.project)).toEqual(["a", "b", "c"]);
  });
});

describe("dragging tabs while a project is hidden", () => {
  it("puts the hidden project back in its slot when it is shown", async () => {
    const configs = ["first", "second", "third"].map((project) => ({ project }) as ProjectConfig);
    await saveTabOrder(["first", "second", "third"]);
    await setProjectHidden("second", true);
    // The tab row shows first and third; the user drags third before first.
    await saveVisibleTabOrder(configs, await hiddenProjects(), ["third", "first"]);
    await setProjectHidden("second", false);
    expect((await inTabOrder(configs)).map((config) => config.project)).toEqual(["third", "second", "first"]);
  });
});
