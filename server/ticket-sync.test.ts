import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { pullStep, pullThenPush } from "./ticket-sync";
import { createTicketStore } from "./ticket-store";

let scratch: string;

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", ["-C", cwd, "-c", "user.name=T", "-c", "user.email=t@t", ...args], { encoding: "utf8" }).trim();
}

/** A clone of the bare origin on taro/tickets; the first one seeds the branch. */
function clone(name: string, seed: boolean): string {
  const path = join(scratch, name);
  execFileSync("git", ["clone", "-q", join(scratch, "origin.git"), path], { encoding: "utf8", stdio: "pipe" });
  git(path, "checkout", "-q", "-B", "taro/tickets");
  if (seed) {
    mkdirSync(join(path, "tickets"));
    writeFileSync(join(path, "tickets", ".gitkeep"), "");
    writeFileSync(join(path, "tracker.json"), `${JSON.stringify({ schema: 1, prefix: "TR", padding: 3, lastId: 0, lastChild: {} })}\n`);
    writeFileSync(join(path, ".gitignore"), ".taro/\ntickets/.*.tmp\n");
    git(path, "add", "-A");
    git(path, "commit", "-q", "-m", "seed");
    git(path, "push", "-q", "-u", "origin", "taro/tickets");
  } else {
    git(path, "fetch", "-q", "origin");
    git(path, "reset", "-q", "--hard", "origin/taro/tickets");
  }
  return path;
}

const idsIn = (path: string): string[] => readdirSync(join(path, "tickets")).filter((name) => name.endsWith(".md")).sort().map((name) => name.slice(0, -3));
const create = (path: string, title: string) => () => createTicketStore(path).create({ title });

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), "ticket-sync-"));
  execFileSync("git", ["init", "-q", "--bare", "-b", "main", join(scratch, "origin.git")]);
});
afterEach(() => rmSync(scratch, { recursive: true, force: true }));

describe("pullThenPush", { timeout: 30_000 }, () => {
  it("numbers two simultaneous creates differently and both sync", async () => {
    const one = clone("one", true);
    const two = clone("two", false);
    const [first, second] = await Promise.all([pullThenPush(one, create(one, "A")), pullThenPush(two, create(two, "B"))]);
    expect(first.synced).toBe(true);
    expect(second.synced).toBe(true);
    expect(first.result.id).not.toBe(second.result.id);
    git(one, "fetch", "-q", "origin");
    expect(git(one, "ls-tree", "--name-only", "origin/taro/tickets", "tickets/").split("\n")).toEqual(expect.arrayContaining(["tickets/TR-001.md", "tickets/TR-002.md"]));
  });

  it("retries a rejected push on origin's state, and names the clash after three", async () => {
    const one = clone("one", true);
    const two = clone("two", false);
    let runs = 0;
    const raced = await pullThenPush(one, async () => {
      runs += 1;
      if (runs === 1) await pullThenPush(two, create(two, "Winner"));
      return createTicketStore(one).create({ title: "Loser" });
    });
    expect(runs).toBe(2);
    expect(raced.synced).toBe(true);
    expect(raced.result.id).toBe("TR-002");
    expect(idsIn(one)).toEqual(["TR-001", "TR-002"]);

    let attempts = 0;
    await expect(
      pullThenPush(one, async () => {
        attempts += 1;
        await pullThenPush(two, create(two, `Racer ${attempts}`));
        return createTicketStore(one).create({ title: "Never" });
      }),
    ).rejects.toThrow(/3 times.*rejected/);
    expect(attempts).toBe(3);
    expect(git(one, "status", "--porcelain")).toBe("");
  });

  it("re-runs a change to the same ticket on the winner's file", async () => {
    const one = clone("one", true);
    await pullThenPush(one, create(one, "Shared"));
    const two = clone("two", false);
    let runs = 0;
    await pullThenPush(one, async () => {
      runs += 1;
      if (runs === 1) await pullThenPush(two, () => createTicketStore(two).edit("TR-001", { appendNotes: ["from two"], addLabels: ["two"] }));
      return createTicketStore(one).edit("TR-001", { appendNotes: ["from one"], addLabels: ["one"] });
    });
    const final = await createTicketStore(one).read("TR-001");
    expect(runs).toBe(2);
    expect(final.labels).toEqual(expect.arrayContaining(["one", "two"]));
    expect(final.notes).toContain("from two");
    expect(final.notes).toContain("from one");
    expect(git(one, "rev-parse", "HEAD")).toBe(git(one, "rev-parse", "origin/taro/tickets"));
  });

  it("makes the ticket locally with no origin, then renumbers it when origin took the number", async () => {
    const one = clone("one", true);
    const two = clone("two", false);
    // Offline: origin's address is broken for the first create.
    const address = git(one, "remote", "get-url", "origin");
    git(one, "remote", "set-url", "origin", join(scratch, "missing.git"));
    const offline = await pullThenPush(one, create(one, "Made offline"));
    expect(offline.synced).toBe(false);
    expect(offline.notes.join(" ")).toMatch(/Not synced/);
    expect(offline.result.id).toBe("TR-001");
    // Meanwhile another host takes TR-001.
    await pullThenPush(two, create(two, "Taken first"));
    git(one, "remote", "set-url", "origin", address);
    const later = await pullStep(one);
    expect(later.notes.join(" ")).toMatch(/TR-001 was already taken.*now TR-002/);
    expect(idsIn(one)).toEqual(["TR-001", "TR-002"]);
    expect((await createTicketStore(one).read("TR-001")).title).toBe("Taken first");
    expect((await createTicketStore(one).read("TR-002")).title).toBe("Made offline");
    const next = await pullThenPush(one, create(one, "After"));
    expect(next.synced).toBe(true);
    expect(next.result.id).toBe("TR-003");
    expect(git(one, "rev-parse", "HEAD")).toBe(git(one, "rev-parse", "origin/taro/tickets"));
  });

  it("makes the change locally when the tracker has no origin", async () => {
    const path = join(scratch, "plain");
    mkdirSync(join(path, "tickets"), { recursive: true });
    const outcome = await pullThenPush(path, create(path, "Local"));
    expect(outcome.synced).toBe(false);
    expect(existsSync(join(path, "tickets", "TR-001.md"))).toBe(true);
    expect(readFileSync(join(path, "tickets", "TR-001.md"), "utf8")).toContain("Local");
  });

  it("does not hang when change takes the lock itself while the watch pulls", async () => {
    const one = clone("one", true);
    const results = await Promise.all([
      pullThenPush(one, create(one, "A")),
      pullStep(one),
      pullThenPush(one, () => createTicketStore(one).edit("TR-001", { addLabels: ["claimed"] }).catch(() => null)),
    ]);
    expect(results[0].synced).toBe(true);
    expect(idsIn(one).length).toBeGreaterThanOrEqual(1);
  }, 30_000);

  it("keeps a write another process makes while the change runs when the push is rejected", async () => {
    const one = clone("one", true);
    await pullThenPush(one, create(one, "Seed"));
    const two = clone("two", false);
    // Made from outside the sync's call (a daemon's write), 400 ms in: while `change` is still running.
    const other = new Promise<void>((resolve) => setTimeout(() => createTicketStore(one).edit("TR-001", { appendNotes: ["MILESTONE 2026-12-14T05:00Z — made meanwhile"] }).then(() => resolve()), 400));
    const outcome = await pullThenPush(one, async () => {
      // Another host pushes first, so this host's push is rejected and the change runs again.
      if (idsIn(two).length < 2) await pullThenPush(two, create(two, "Theirs"));
      await new Promise((resolve) => setTimeout(resolve, 800));
      return createTicketStore(one).create({ title: "Mine" });
    });
    await other;
    expect(outcome.synced).toBe(true);
    expect((await createTicketStore(one).read("TR-001")).notes).toContain("made meanwhile");
    expect(idsIn(one)).toHaveLength(3);
  });

  it("never talks to origin for a project that keeps its tickets local", async () => {
    const one = clone("one", true);
    const two = clone("two", false);
    writeFileSync(join(scratch, "taro.json"), JSON.stringify({ trackerSync: "local" }));
    const outcome = await pullThenPush(one, create(one, "Private"));
    expect(outcome).toMatchObject({ synced: false, notes: [] });
    git(two, "fetch", "-q", "origin");
    expect(git(two, "ls-tree", "--name-only", "origin/taro/tickets", "tickets/")).not.toContain("TR-001");
    expect((await pullStep(one)).reached).toBe(false);
  });

  it("leaves a ticket changed on both hosts to the watch's rebase instead of setting this host's copy aside", async () => {
    const one = clone("one", true);
    await pullThenPush(one, create(one, "Shared"));
    const two = clone("two", false);
    await pullThenPush(two, () => createTicketStore(two).edit("TR-001", { appendNotes: ["MILESTONE 2026-12-14T05:00Z — theirs"] }));
    await createTicketStore(one).edit("TR-001", { appendNotes: ["MILESTONE 2026-12-14T05:01Z — mine"] });
    const stepped = await pullStep(one);
    expect(stepped.notes).toEqual([]);
    expect(existsSync(join(one, ".taro", "unsynced"))).toBe(false);
    expect(readFileSync(join(one, "tickets", "TR-001.md"), "utf8")).toContain("mine");
    expect(readFileSync(join(one, "tickets", "TR-001.md"), "utf8")).not.toContain("theirs");
  });

  it("refuses a retry that would set aside this host's edit of a ticket both hosts changed", async () => {
    const one = clone("one", true);
    await pullThenPush(one, create(one, "Shared"));
    const two = clone("two", false);
    await pullThenPush(two, () => createTicketStore(two).edit("TR-001", { appendNotes: ["MILESTONE 2026-12-14T05:00Z — theirs"] }));
    await createTicketStore(one).edit("TR-001", { appendNotes: ["MILESTONE 2026-12-14T05:01Z — mine"] });
    await expect(pullThenPush(one, create(one, "Unrelated"))).rejects.toThrow(/TR-001 changed on both hosts/);
    expect(existsSync(join(one, ".taro", "unsynced"))).toBe(false);
    expect(readFileSync(join(one, "tickets", "TR-001.md"), "utf8")).toContain("mine");
  });
});
