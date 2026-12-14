import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { claimedBy } from "../shared/execution";
import { claimTicket } from "./ticket-claim";
import { createTicketStore } from "./ticket-store";
import { pullThenPush } from "./ticket-sync";

let scratch: string;

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", ["-C", cwd, "-c", "user.name=T", "-c", "user.email=t@t", ...args], { encoding: "utf8" }).trim();
}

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

const notesOf = async (path: string) => (await createTicketStore(path).read("TR-001")).notes;

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), "ticket-claim-"));
  execFileSync("git", ["init", "-q", "--bare", "-b", "main", join(scratch, "origin.git")]);
});
afterEach(() => rmSync(scratch, { recursive: true, force: true }));

describe("claimTicket", { timeout: 30_000 }, () => {
  async function twoClones() {
    const one = clone("one", true);
    await pullThenPush(one, () => createTicketStore(one).create({ title: "Work" }));
    const two = clone("two", false);
    return { one, two };
  }

  it("lets exactly one of two hosts claim a ticket, and the same host twice", async () => {
    const { one, two } = await twoClones();
    const [first, second] = await Promise.all([claimTicket(one, "TR-001", "devbox"), claimTicket(two, "TR-001", "macbook")]);
    expect([first.won, second.won].filter(Boolean)).toHaveLength(1);
    const winner = first.won ? "devbox" : "macbook";
    expect(first.won ? second : first).toEqual({ won: false, by: winner });
    expect(claimedBy(await notesOf(winner === "devbox" ? one : two))).toBe(winner);
    expect(await claimTicket(winner === "devbox" ? one : two, "TR-001", winner)).toEqual({ won: true });
    expect((await notesOf(winner === "devbox" ? one : two)).match(/CLAIM/g)).toHaveLength(1);
  });

  it("is startable again after a RELEASE or a new EXECUTION record", async () => {
    const { one, two } = await twoClones();
    await claimTicket(one, "TR-001", "devbox");
    expect(await claimTicket(two, "TR-001", "macbook")).toEqual({ won: false, by: "devbox" });
    await pullThenPush(one, () => createTicketStore(one).edit("TR-001", { appendNotes: ["RELEASE 2026-12-14T05:00Z — resumed by the user"] }));
    expect(await claimTicket(two, "TR-001", "macbook")).toEqual({ won: true });
  });

  it("claims locally when origin cannot be reached, so a single host's owner is never stuck in Queued", async () => {
    const { one } = await twoClones();
    git(one, "remote", "set-url", "origin", join(scratch, "missing.git"));
    expect(await claimTicket(one, "TR-001", "devbox")).toEqual({ won: true });
    expect(claimedBy(await notesOf(one))).toBe("devbox");
  });
});
