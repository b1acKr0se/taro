/**
 * Ticket numbers and edits across hosts. Each host keeps its own clone of the tracker branch, so two
 * hosts can create or change tickets at once. A change is made on top of origin's current state and
 * pushed without force; a rejected push means someone else got there first, so the branch is reset
 * to origin and the change is made again on what they wrote. There is no rebase or merge, so there
 * is never a file conflict to resolve.
 *
 * One attempt (pull, change, commit, push) holds the tracker lock, which the store's own writes
 * inside `change` may take again, so a write another process makes meanwhile waits and is never
 * swept into a branch reset. Correctness across hosts still comes from the rejected push.
 *
 * Runs under plain `node` type stripping too (the `taro` command): erasable TypeScript only, `.ts`
 * import extensions, Node builtins only, git only through `process.ts`.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { parseTicket, serializeTicket } from "../shared/ticket-format.ts";
import { commandError, runCommand } from "./process.ts";
import { createTicketStore } from "./ticket-store.ts";

const BRANCH = "taro/tickets";
const REMOTE_REF = `refs/remotes/origin/${BRANCH}`;
const MAX_TRIES = 3;
// Network steps run under the tracker lock, so an unreachable origin must not hold it past the lock's own 30 s wait.
const GIT_TIMEOUT_MS = 10_000;
const TICKET_PATH = /^tickets\/([A-Za-z][A-Za-z0-9]*-\d+(?:\.\d+)*)\.md$/;

export interface SyncOutcome<T> {
  result: T;
  /** False when origin was not reached (none, or no network): the change is local until a later sync pushes it. */
  synced: boolean;
  /** What happened that the person should know: why it is not synced, a ticket renumbered. */
  notes: string[];
}

interface Git {
  (args: readonly string[]): Promise<{ code: number | null; stdout: string; stderr: string }>;
}

function gitIn(trackerPath: string): Git {
  return (args) => runCommand("git", ["-C", trackerPath, ...args], { timeoutMs: GIT_TIMEOUT_MS });
}

async function gitOut(git: Git, args: readonly string[]): Promise<string> {
  const result = await git(args);
  if (result.code !== 0) throw new Error(`git ${args.join(" ")} failed: ${commandError(result)}`);
  return result.stdout.trim();
}

/** Commits what the store wrote, never `.taro/` or a temp file. */
async function commitPending(trackerPath: string, git: Git): Promise<void> {
  const paths = ["tickets"];
  const tracked = (await gitOut(git, ["ls-files", "--", "tracker.json"])) !== "";
  const present = await readFile(join(trackerPath, "tracker.json"), "utf8").then(() => true, () => false);
  if (tracked || present) paths.push("tracker.json");
  await gitOut(git, ["add", "-A", "--", ...paths, ":(exclude)tickets/*.tmp"]);
  if ((await git(["diff", "--cached", "--quiet"])).code === 0) return;
  await gitOut(git, ["-c", "user.name=Taro", "-c", "user.email=taro@localhost", "commit", "--no-verify", "-q", "-m", "taro: update tracker"]);
}

/** A project that keeps its tickets local (its `taro.json` beside the tracker) never talks to origin; no config at all (a scratch tracker) syncs. */
async function keepsLocal(trackerPath: string): Promise<boolean> {
  try {
    const config = JSON.parse(await readFile(join(dirname(trackerPath), "taro.json"), "utf8")) as { trackerSync?: unknown };
    return config.trackerSync !== "remote";
  } catch {
    return false;
  }
}

async function hasOrigin(git: Git): Promise<boolean> {
  const result = await git(["remote"]);
  return result.code === 0 && result.stdout.split("\n").map((line) => line.trim()).includes("origin");
}

/** "reached": origin's branch is fetched (or has none yet); "unreachable": no network or origin refused. */
async function fetchOrigin(git: Git): Promise<"reached" | "unreachable"> {
  const result = await git(["fetch", "--quiet", "origin", `+refs/heads/${BRANCH}:${REMOTE_REF}`]);
  if (result.code === 0 || /couldn't find remote ref/i.test(result.stderr)) return "reached";
  return "unreachable";
}

async function refExists(git: Git, ref: string): Promise<boolean> {
  return (await git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`])).code === 0;
}

async function isAncestor(git: Git, ancestor: string, descendant: string): Promise<boolean> {
  return (await git(["merge-base", "--is-ancestor", ancestor, descendant])).code === 0;
}

function rootOf(id: string): string {
  return id.split(".")[0] as string;
}

/**
 * Makes the working tree origin's branch plus the work `localRef` has that origin lacks, committed on
 * top. Tickets new here whose number origin already uses are renumbered; a ticket changed on both
 * sides keeps origin's file and the local text is kept under `.taro/unsynced/`, or with "leave" nothing is
 * touched, so the watch's own rebase finds the conflict and the board offers its keep-local / keep-remote
 * choice. Returns what it did.
 */
async function integrate(trackerPath: string, git: Git, localRef: string, onBothChanged: "keep-origin" | "leave" | "refuse" = "keep-origin"): Promise<string[]> {
  if (!(await refExists(git, REMOTE_REF))) return [];
  const notes: string[] = [];
  if (await isAncestor(git, REMOTE_REF, localRef)) {
    if ((await gitOut(git, ["rev-parse", "HEAD"])) !== (await gitOut(git, ["rev-parse", localRef]))) await gitOut(git, ["reset", "--hard", "-q", localRef]);
    return notes;
  }
  if (await isAncestor(git, localRef, REMOTE_REF)) {
    await gitOut(git, ["reset", "--hard", "-q", REMOTE_REF]);
    return notes;
  }
  const base = await gitOut(git, ["merge-base", localRef, REMOTE_REF]);
  const localDiff = (await gitOut(git, ["diff", "--name-status", "--no-renames", base, localRef, "--", "tickets"])).split("\n").filter((line) => line !== "");
  const remoteChanged = new Set((await gitOut(git, ["diff", "--name-only", "--no-renames", base, REMOTE_REF, "--", "tickets"])).split("\n"));
  const localTracker = JSON.parse((await git(["show", `${localRef}:tracker.json`])).stdout || "{}") as { lastId?: number };
  const added: string[] = [];
  const modified: string[] = [];
  for (const line of localDiff) {
    const [status, path] = line.split("\t") as [string, string];
    if (status === "A") added.push(path);
    else if (status === "M") modified.push(path);
  }
  const both = modified.filter((path) => remoteChanged.has(path));
  if (onBothChanged === "leave" && both.length > 0) return [];
  if (onBothChanged === "refuse" && both.length > 0) {
    throw new Error(`${both.map((path) => path.slice("tickets/".length, -".md".length)).join(", ")} changed on both hosts: resolve the sync conflict on the board, then run this again.`);
  }
  const contents = new Map<string, string>();
  for (const path of [...added, ...modified]) contents.set(path, (await git(["show", `${localRef}:${path}`])).stdout);

  await gitOut(git, ["reset", "--hard", "-q", REMOTE_REF]);

  const remoteNames = new Set((await gitOut(git, ["ls-tree", "--name-only", REMOTE_REF, "tickets/"])).split("\n"));
  const remoteTracker = JSON.parse((await git(["show", `${REMOTE_REF}:tracker.json`])).stdout || "{}") as { prefix?: string; lastId?: number };
  const prefix = remoteTracker.prefix ?? "TR";
  // Roots taken on origin or by a ticket kept from here: a renumbered ticket takes the next one above all of them.
  let highest = Math.max(remoteTracker.lastId ?? 0, localTracker.lastId ?? 0);
  for (const name of remoteNames) highest = Math.max(highest, Number(new RegExp(`^tickets/${prefix}-(\\d+)\\.md$`).exec(name)?.[1] ?? 0));
  const roots = new Map<string, string>();
  for (const path of added) {
    const id = TICKET_PATH.exec(path)?.[1];
    if (id === undefined) continue;
    const root = rootOf(id);
    if (roots.has(root) || !remoteNames.has(`tickets/${root}.md`)) continue;
    const digits = /-(\d+)$/.exec(root)?.[1]?.length ?? 3;
    highest += 1;
    const renamed = `${root.replace(/-\d+$/, "")}-${String(highest).padStart(digits, "0")}`;
    roots.set(root, renamed);
    notes.push(`${root} was already taken on origin: the ticket made here is now ${renamed}.`);
  }
  const renumber = (id: string): string => {
    const renamed = roots.get(rootOf(id));
    return renamed === undefined ? id : `${renamed}${id.slice(rootOf(id).length)}`;
  };

  await mkdir(join(trackerPath, "tickets"), { recursive: true });
  for (const path of added) {
    const id = TICKET_PATH.exec(path)?.[1];
    const text = contents.get(path) ?? "";
    if (id === undefined) continue;
    const newId = renumber(id);
    let output = text;
    if (newId !== id || [...roots.keys()].some((root) => text.includes(root))) {
      const parsed = parseTicket(text, path);
      if (parsed.ok) {
        const ticket = parsed.ticket;
        ticket.id = newId;
        ticket.parent = ticket.parent === null ? null : renumber(ticket.parent);
        ticket.dependsOn = ticket.dependsOn.map(renumber);
        output = serializeTicket(ticket);
      }
    }
    await writeFile(join(trackerPath, "tickets", `${newId}.md`), output);
  }
  for (const path of modified) {
    const name = path.slice("tickets/".length);
    if (remoteChanged.has(path)) {
      const kept = join(trackerPath, ".taro", "unsynced");
      await mkdir(kept, { recursive: true });
      await writeFile(join(kept, name), contents.get(path) ?? "");
      notes.push(`${name.slice(0, -".md".length)} changed on origin too: origin's version is kept, yours is in .taro/unsynced/${name}.`);
    } else {
      await writeFile(join(trackerPath, path), contents.get(path) ?? "");
    }
  }
  // Keep the counter at or above every number handed out here, so the next ticket does not reuse one.
  const trackerText = await readFile(join(trackerPath, "tracker.json"), "utf8").catch(() => null);
  if (trackerText !== null) {
    const tracker = JSON.parse(trackerText) as { lastId?: number };
    if ((tracker.lastId ?? 0) < highest) {
      tracker.lastId = highest;
      await writeFile(join(trackerPath, "tracker.json"), `${JSON.stringify(tracker)}\n`);
    }
  }
  await commitPending(trackerPath, git);
  return notes;
}

/**
 * The pull step on its own, for the watch's minute pull: commits pending writes, fetches and brings
 * work made offline on top of origin (renumbering a clash), all under the tracker lock. Does not push.
 */
export async function pullStep(trackerPath: string): Promise<{ reached: boolean; notes: string[] }> {
  const git = gitIn(trackerPath);
  if ((await keepsLocal(trackerPath)) || !(await hasOrigin(git))) return { reached: false, notes: [] };
  const store = createTicketStore(trackerPath);
  return store.withLock(async () => {
    await commitPending(trackerPath, git);
    if ((await fetchOrigin(git)) === "unreachable") return { reached: false, notes: [] };
    return { reached: true, notes: await integrate(trackerPath, git, "HEAD", "leave") };
  });
}

/** Commits and pushes under the lock: "pushed", "rejected" (someone else pushed first) or "unreachable". */
async function pushStep(trackerPath: string, git: Git): Promise<"pushed" | "rejected" | "unreachable"> {
  return createTicketStore(trackerPath).withLock(async () => {
    await commitPending(trackerPath, git);
    const push = await git(["push", "origin", `HEAD:refs/heads/${BRANCH}`]);
    if (push.code === 0) {
      await git(["update-ref", REMOTE_REF, "HEAD"]);
      return "pushed";
    }
    return /rejected|non-fast-forward|fetch first|stale info/i.test(push.stderr) ? "rejected" : "unreachable";
  });
}

/**
 * Runs `change` on top of origin's current state and pushes it, again on what origin then holds when
 * the push is rejected, up to three tries. With no origin or no network the change is made locally
 * and `synced` is false; the next call or the watch's pull pushes it.
 */
export async function pullThenPush<T>(trackerPath: string, change: () => Promise<T>): Promise<SyncOutcome<T>> {
  const git = gitIn(trackerPath);
  const notes: string[] = [];
  if (await keepsLocal(trackerPath)) return { result: await change(), synced: false, notes };
  if (!(await hasOrigin(git))) {
    // A tracker that is no git repository at all (a scratch folder) is not meant to sync: nothing to say.
    if ((await git(["rev-parse", "--git-dir"])).code === 0) notes.push("Not synced: this tracker has no origin.");
    return { result: await change(), synced: false, notes };
  }
  const store = createTicketStore(trackerPath);
  for (let attempt = 1; attempt <= MAX_TRIES; attempt += 1) {
    const done = await store.withLock(async (): Promise<SyncOutcome<T> | null> => {
      const pulled = await pullStep(trackerPath);
      notes.push(...pulled.notes);
      if (!pulled.reached) {
        notes.push("Not synced: origin could not be reached; it is pushed by the next sync.");
        return { result: await change(), synced: false, notes };
      }
      const before = await gitOut(git, ["rev-parse", "HEAD"]);
      const result = await change();
      const pushed = await pushStep(trackerPath, git);
      if (pushed === "pushed") return { result, synced: true, notes };
      if (pushed === "unreachable") {
        notes.push("Not synced: origin could not be reached; it is pushed by the next sync.");
        return { result, synced: false, notes };
      }
      // Rejected: put the branch back on origin plus the work made before this change, then make the change again.
      if ((await fetchOrigin(git)) === "reached") notes.push(...(await integrate(trackerPath, git, before, "refuse")));
      return null;
    });
    if (done !== null) return done;
  }
  throw new Error(`Origin's tickets changed ${MAX_TRIES} times while this change was pushed (the push was rejected each time); the change was not made. Run it again.`);
}
