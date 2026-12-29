// The start question: asked only for an empty repository with no tickets and no choice, answered once.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ProjectConfigSchema, type ProjectConfig } from "../shared/project";
import { buildGap } from "../shared/approval-gate";
import { EXTERNAL_HOST_LABEL } from "../shared/external-host";
import type { StoredDecision } from "../shared/state";
import { Actions } from "./actions";
import type { PaseoApi } from "./host-types";
import { nextStepAnswer } from "./next-step";
import { deliverCommand } from "./owner-commands";
import { createTicketStore } from "./ticket-store";
import { viewTicket } from "./tickets";
import { managerPrompt, newProjectPending, resolveManager, tellManager } from "./manager";
import { onboardProject } from "./onboard";
import { asksStart, chooseStart, forgetStartAnswers, readOrSetStage, repositoryIsEmpty } from "./project-start";
import { projectPaths, readProjectConfig, writeProjectConfig } from "./projects";

vi.mock("./manager", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./manager")>()),
  resolveManager: vi.fn(),
  tellManager: vi.fn(),
}));

const resolveManagerMock = vi.mocked(resolveManager);
const tellManagerMock = vi.mocked(tellManager);
const paseo = {} as PaseoApi;

let scratch = "";
let repo = "";
const savedHome = process.env.PASEO_HOME;

function git(...args: string[]): string {
  return execFileSync("git", ["-C", repo, "-c", "user.name=Test", "-c", "user.email=test@localhost", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" });
}

async function project(overrides: Partial<ProjectConfig> = {}): Promise<ProjectConfig> {
  const config = await writeProjectConfig({
    repoPath: repo,
    baseBranch: "main",
    ticketPrefix: "NA",
    manager: { model: "claude/haiku", thinking: "" },
    owner: { model: "claude/haiku", thinking: "" },
    subagentModels: [],
    delivery: "local-only",
    acceptAlsoMerges: true,
    mergeMethod: "merge",
    trackerSync: "local",
    compactThresholdTokens: 250_000,
    idleCompactThresholdTokens: 200_000,
    maxParallelOwners: 3,
    notify: true,
    schemaVersion: 1,
    project: "notes-app",
    paseoProjectId: "p1",
    managerAgentId: "",
    managerWorkspaceId: "",
    start: null,
    stage: "stable",
    ...overrides,
  });
  mkdirSync(join((await projectPaths("notes-app")).tracker, "tickets"), { recursive: true });
  return config;
}

async function addTicket(): Promise<void> {
  writeFileSync(join((await projectPaths("notes-app")).tracker, "tickets", "NA-1.md"), "---\nid: \"NA-1\"\n---\n");
}

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), "taro-project-start-"));
  process.env.PASEO_HOME = join(scratch, "paseo");
  repo = join(scratch, "repo");
  mkdirSync(repo);
  execFileSync("git", ["-C", repo, "init", "-q", "-b", "main"]);
  forgetStartAnswers();
  resolveManagerMock.mockReset();
  tellManagerMock.mockReset();
  resolveManagerMock.mockResolvedValue({ agent: { id: "m1" } as never });
  tellManagerMock.mockResolvedValue({ agentId: "m1", queued: false });
});

afterEach(() => {
  if (savedHome === undefined) delete process.env.PASEO_HOME;
  else process.env.PASEO_HOME = savedHome;
  rmSync(scratch, { recursive: true, force: true });
});

describe("whether a project asks", () => {
  it("empty repository with no tickets asks", async () => {
    // No commits at all yet.
    expect(await asksStart(await project())).toBe(true);
    git("commit", "-q", "--allow-empty", "-m", "start");
    forgetStartAnswers();
    expect(await asksStart(await project())).toBe(true);
  });

  it("a commit with files does not ask", async () => {
    writeFileSync(join(repo, "README.md"), "# notes\n");
    git("add", "README.md");
    git("commit", "-q", "-m", "readme");
    expect(await asksStart(await project())).toBe(false);
  });

  it("two commits, even empty ones, do not ask", async () => {
    git("commit", "-q", "--allow-empty", "-m", "one");
    git("commit", "-q", "--allow-empty", "-m", "two");
    expect(await repositoryIsEmpty(repo)).toBe(false);
  });

  it("a ticket in the tracker does not ask", async () => {
    git("commit", "-q", "--allow-empty", "-m", "start");
    const config = await project();
    await addTicket();
    expect(await asksStart(config)).toBe(false);
  });

  it("a stored choice does not ask", async () => {
    git("commit", "-q", "--allow-empty", "-m", "start");
    expect(await asksStart(await project({ start: "existing" }))).toBe(false);
    expect(await asksStart(await project({ start: "new" }))).toBe(false);
  });

  it("a repository git cannot read does not ask", async () => {
    const notRepository = join(scratch, "plain");
    mkdirSync(notRepository);
    expect(await repositoryIsEmpty(notRepository)).toBeNull();
    expect(await asksStart(await project({ repoPath: notRepository }))).toBe(false);
    expect(await asksStart(await project({ repoPath: join(scratch, "missing") }))).toBe(false);
  });

  it("untracked files do not ask", async () => {
    git("commit", "-q", "--allow-empty", "-m", "start");
    writeFileSync(join(repo, "README.md"), "# notes\n");
    expect(await asksStart(await project())).toBe(false);
    // An ignored file alone leaves it empty.
    rmSync(join(repo, "README.md"));
    writeFileSync(join(repo, ".git", "info", "exclude"), "*.log\n");
    writeFileSync(join(repo, "debug.log"), "x\n");
    forgetStartAnswers();
    expect(await asksStart(await project())).toBe(true);
  });

  it("remembers work git found, so the next ask runs no git", async () => {
    writeFileSync(join(repo, "README.md"), "# notes\n");
    const config = await project();
    expect(await asksStart(config)).toBe(false);
    rmSync(join(repo, "README.md"));
    expect(await asksStart(config)).toBe(false);
    // Another repository path is asked afresh.
    const other = join(scratch, "other");
    mkdirSync(other);
    execFileSync("git", ["-C", other, "init", "-q", "-b", "main"]);
    expect(await asksStart(await project({ repoPath: other }))).toBe(true);
  });
});

describe("choosing", () => {
  beforeEach(() => {
    git("commit", "-q", "--allow-empty", "-m", "start");
  });

  it("defaults legacy projects to stable and changes only the stage in either direction", async () => {
    const original = await project();
    const { stage, ...legacy } = original;
    writeFileSync((await projectPaths(original.project)).config, JSON.stringify(legacy));
    expect(await readOrSetStage(original.project)).toEqual({ project: original.project, stage: "stable" });
    expect(ProjectConfigSchema.safeParse({ ...original, stage: "invalid" }).success).toBe(false);
    await readOrSetStage(original.project, "prototype");
    expect(await readProjectConfig(original.project)).toEqual({ ...original, stage: "prototype" });
    await readOrSetStage(original.project, "stable");
    expect(await readProjectConfig(original.project)).toEqual(original);
  });

  it("saves the prototype choice before notifying a manager, including a later launch", async () => {
    await project();
    const result = await chooseStart(paseo, "notes-app", "new", "prototype");
    expect(result.told).toBe(true);
    expect(await readProjectConfig("notes-app")).toMatchObject({ stage: "prototype", start: "new" });
    expect(tellManagerMock.mock.calls[0]?.[2]).toContain("new prototype");
    expect(await managerPrompt("notes-app", false, null)).toContain("new prototype");
    await addTicket();
    expect(await managerPrompt("notes-app", false, null)).not.toContain("new prototype");
  });

  it("keeps the prototype through edits, checks the offered head and merges only on Accept", async () => {
    const { project: name } = await project();
    await chooseStart(paseo, name, "new", "prototype");
    const { tracker } = await projectPaths(name);
    const store = createTicketStore(tracker, { prefix: "NA" });
    // No live agents needed. The project, tickets, delivery and local merge are real.
    const { id } = await store.create({ title: "Notes", labels: [EXTERNAL_HOST_LABEL] });
    const branch = `taro/${id.toLowerCase()}`;
    const step = async () => (await nextStepAnswer(name, id)).page;
    expect(await step()).toBe("levels/prototype.md");
    await readOrSetStage(name, "stable");
    await store.edit(id, { status: "In Progress", finalSummary: "Open the notes page." });
    const decision = { project: name, ticket: id, id: "look", agentRole: "owner", status: "open" } as StoredDecision;
    const questions = [decision];
    const actions = new Actions({ allDecisions: async () => questions } as never, {} as never, {} as never, {} as never, {} as never);
    const accept = async () => {
      await actions.accept(paseo, name, id);
      await actions.acceptRunning(name, id);
    };
    const deliver = () => deliverCommand(
      { store, trackerPath: tracker, ticket: id, evidenceFromChecks: false },
      { cwd: repo, env: { PASEO_HOME: process.env.PASEO_HOME, TARO_PROJECT: name }, stdout: vi.fn(), stderr: vi.fn() },
    );
    const base = git("rev-parse", "main");
    git("switch", "-q", "-c", branch);
    const change = (title: string) => {
      writeFileSync(join(repo, "index.html"), `<h1>${title}</h1>`);
      git("add", "index.html");
      git("commit", "-qm", title);
    };
    change("Notes");
    expect(await deliver()).toBe(1);
    const check = (result: string) => store.appendNote(id, `EVIDENCE 2026-01-01T00:00Z — prototype\ncheck: open notes — ${result}`);
    await check("Notes heading");
    expect(await deliver()).toBe(0);
    expect(await step()).toBeNull();
    await expect(accept()).rejects.toThrow(/waits on its question/);
    questions.pop();
    await actions.requestChanges(paseo, name, id, "Show local notes");
    expect(await step()).toBe("levels/prototype.md");
    change("Local notes");
    await expect(accept()).rejects.toThrow(/EVIDENCE/);
    expect(await deliver()).toBe(1);
    await check("Local notes heading");
    expect(await deliver()).toBe(0);
    change("My local notes");
    await accept();
    expect((await store.read(id)).notes).toContain("moved to");
    expect(git("rev-parse", "main")).toBe(base);
    await check("My local notes heading");
    expect(await deliver()).toBe(0);
    git("switch", "-q", "main");
    await accept();
    expect(git("rev-parse", "main")).toBe(git("rev-parse", branch));
    expect(await viewTicket(tracker, id)).toMatchObject({ stage: "prototype", status: "Done", implementationPlan: null });
  });

  it("restores Stable approval and review for sensitive scope discovered during a prototype", async () => {
    const { project: name } = await project({ stage: "prototype" });
    const { tracker } = await projectPaths(name);
    const store = createTicketStore(tracker);
    const { id } = await store.create({ title: "Mock checkout", status: "In Progress" });
    async function gap() {
      const detail = await viewTicket(tracker, id);
      return buildGap({ ...detail, plan: detail.implementationPlan, criteria: 0, notes: detail.implementationNotes });
    }
    expect(await gap()).toBeNull();
    await store.edit(id, { addLabels: ["risk"], appendNotes: ["MILESTONE 2026-01-01T00:00Z — Real payments requested"] });
    expect(await gap()).toBe("no-plan");
    await store.edit(id, { plan: "Charge a real card" });
    expect(await gap()).toBe("no-approval");
    await store.appendNote(id, "APPROVAL 2026-01-01T00:01Z — user approved");
    expect(await gap()).toBeNull();
    await store.edit(id, { status: "Reviewing" });
    expect((await nextStepAnswer(name, id)).page).toBe("phases/review.md");
    expect((await readOrSetStage(name)).stage).toBe("prototype");
  });

  it("keeps the chosen stage for existing work, and lets New stable override setup", async () => {
    await project({ stage: "prototype" });
    await chooseStart(paseo, "notes-app", "existing");
    expect(await readProjectConfig("notes-app")).toMatchObject({ stage: "prototype", start: "existing" });
    await project({ stage: "prototype" });
    await chooseStart(paseo, "notes-app", "new", "stable");
    expect(await readProjectConfig("notes-app")).toMatchObject({ stage: "stable", start: "new" });
    expect(tellManagerMock.mock.calls[0]?.[2]).toContain("brand new project");
  });

  it("commits start and stage together on competing choices", async () => {
    await project();
    const results = await Promise.allSettled((["prototype", "stable"] as const).map((stage) => chooseStart(paseo, "notes-app", "new", stage)));
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const winner = results[0]?.status === "fulfilled" ? "prototype" : "stable";
    expect(await readProjectConfig("notes-app")).toMatchObject({ stage: winner, start: "new" });
    expect(tellManagerMock).toHaveBeenCalledTimes(1);
    expect(tellManagerMock.mock.calls[0]?.[2]).toContain(winner === "prototype" ? "new prototype" : "brand new project");
  });

  it("start-new stores the choice and tells the manager", async () => {
    await project();
    expect(await chooseStart(paseo, "notes-app", "new")).toMatchObject({ told: true });
    expect((await readProjectConfig("notes-app"))?.start).toBe("new");
    expect(tellManagerMock).toHaveBeenCalledTimes(1);
    const [, name, text] = tellManagerMock.mock.calls[0] ?? [];
    expect(name).toBe("notes-app");
    expect(text).toContain("The user started notes-app as a brand new project.");
    expect(text).toMatch(/\/skill\/reference\/new-project\.md/);
    expect(text).not.toContain("{{");
  });

  it("start-existing stores the choice and tells no one", async () => {
    await project();
    expect(await chooseStart(paseo, "notes-app", "existing")).toMatchObject({ told: false });
    expect((await readProjectConfig("notes-app"))?.start).toBe("existing");
    expect(tellManagerMock).not.toHaveBeenCalled();
  });

  it("no manager: stored, told at its start", async () => {
    resolveManagerMock.mockResolvedValue({ agent: null });
    await project();
    expect(await chooseStart(paseo, "notes-app", "new")).toMatchObject({ told: false, reason: "no manager running" });
    const config = (await readProjectConfig("notes-app")) as ProjectConfig;
    expect(config.start).toBe("new");
    expect(tellManagerMock).not.toHaveBeenCalled();
    expect(await newProjectPending(config)).toBe(true);
    expect(await managerPrompt("notes-app", false, null)).toContain("The user started notes-app as a brand new project.");
    // Not once the manager has filed a ticket, and never for an existing project.
    await addTicket();
    expect(await newProjectPending(config)).toBe(false);
    expect(await managerPrompt("notes-app", true, null)).not.toContain("brand new project");
    await writeProjectConfig({ ...config, start: "existing" });
    expect(await newProjectPending({ ...config, start: "existing" })).toBe(false);
    expect(await managerPrompt("notes-app", false, null)).not.toContain("brand new project");
  });

  it("a manager's prompt reads the choice as stored when it is built, not as its starter read it", async () => {
    const stale = await project();
    await writeProjectConfig({ ...stale, start: "new" });
    expect(stale.start).toBeNull();
    expect(await managerPrompt(stale.project, false, null)).toContain("brand new project");
  });

  it("a send that fails keeps the choice and says why, without promising the running manager gets it", async () => {
    tellManagerMock.mockRejectedValue(new Error("the manager is gone"));
    await project();
    const answer = await chooseStart(paseo, "notes-app", "new");
    expect(answer).toMatchObject({ told: false, reason: "the manager is gone" });
    expect(answer.message).toContain("could not be told (the manager is gone)");
    expect((await readProjectConfig("notes-app"))?.start).toBe("new");
  });

  it("a second choice refuses", async () => {
    await project();
    await chooseStart(paseo, "notes-app", "new");
    await expect(chooseStart(paseo, "notes-app", "existing")).rejects.toThrow("Already chosen: new.");
    await expect(chooseStart(paseo, "notes-app", "new")).rejects.toThrow("Already chosen: new.");
    expect(tellManagerMock).toHaveBeenCalledTimes(1);
    expect((await readProjectConfig("notes-app"))?.start).toBe("new");
  });

  it("two choices at once: one wins, one message", async () => {
    await project();
    const results = await Promise.allSettled([chooseStart(paseo, "notes-app", "new"), chooseStart(paseo, "notes-app", "new")]);
    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(tellManagerMock).toHaveBeenCalledTimes(1);
  });

  it("a project with work refuses", async () => {
    writeFileSync(join(repo, "README.md"), "# notes\n");
    await project();
    await expect(chooseStart(paseo, "notes-app", "new")).rejects.toThrow("This project already has work; nothing to choose.");
    expect((await readProjectConfig("notes-app"))?.start).toBeNull();
    expect(tellManagerMock).not.toHaveBeenCalled();
  });
});

describe("onboarding", () => {
  it("onboarding keeps the start choice", async () => {
    git("commit", "-q", "--allow-empty", "-m", "start");
    const host = { projects: { list: async () => ({ projects: [{ projectId: "p1", projectRootPath: repo }] }) } } as unknown as PaseoApi;
    const input = {
      project: "notes-app",
      startManager: false,
      settings: {
        repoPath: repo,
        baseBranch: "main",
        ticketPrefix: "NA",
        manager: { model: "claude/haiku", thinking: "" },
        owner: { model: "claude/haiku", thinking: "" },
        subagentModels: [],
        delivery: "local-only" as const,
        acceptAlsoMerges: true,
        mergeMethod: "merge" as const,
        trackerSync: "local" as const,
        compactThresholdTokens: 250_000,
        idleCompactThresholdTokens: 200_000,
        maxParallelOwners: 3,
        notify: true,
      },
    };
    // A new project can pick its stage at setup. An older client omits it on a later save.
    expect((await onboardProject(host, { ...input, settings: { ...input.settings, stage: "prototype" } })).config).toMatchObject({ stage: "prototype", start: null });
    await writeProjectConfig({ ...((await readProjectConfig("notes-app")) as ProjectConfig), start: "new" });
    expect((await onboardProject(host, input)).config).toMatchObject({ stage: "prototype", start: "new" });
    expect((await readProjectConfig("notes-app"))?.start).toBe("new");
  }, 30_000);
});
