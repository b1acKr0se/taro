/**
 * Claiming a Queued ticket across hosts: the claim is a CLAIM record pushed to the shared tracker, so
 * of two hosts starting the same ticket the first push wins and the other reads its claim after the
 * pull. Runs under plain `node` type stripping too: erasable TypeScript, `.ts` imports, no packages.
 */
import { claimedBy, claimRecordText } from "../shared/execution.ts";
import { runCommand } from "./process.ts";
import { createTicketStore } from "./ticket-store.ts";
import { pullStep, pullThenPush } from "./ticket-sync.ts";

const offline = (id: string) => new Error(`Cannot claim ${id} offline: origin could not be reached, so another host might claim it too. Try again when the network is back.`);

export type ClaimResult = { won: true } | { won: false; by: string };

/**
 * Claims the ticket for `host` on top of origin's current state. Another host's claim wins and nothing
 * is written; this host's own claim wins again. With origin unreachable it refuses, as a claim nobody
 * else can see settles nothing; a tracker with no origin at all has one host, so the claim is local.
 */
export async function claimTicket(trackerPath: string, id: string, host: string, now: () => Date = () => new Date()): Promise<ClaimResult> {
  const store = createTicketStore(trackerPath);
  // Refused before anything is written, so no unpushed claim is left to surface later.
  const remotes = await runCommand("git", ["-C", trackerPath, "remote"], { timeoutMs: 10_000 });
  if (remotes.code === 0 && remotes.stdout.split("\n").map((line) => line.trim()).includes("origin") && !(await pullStep(trackerPath)).reached) throw offline(id);
  const outcome = await pullThenPush<ClaimResult>(trackerPath, async () => {
    const ticket = await store.read(id);
    const notes = ticket.notes.trim() === "" ? null : ticket.notes;
    const holder = claimedBy(notes);
    if (holder !== null && holder !== host) return { won: false, by: holder };
    if (holder === null) await store.edit(id, { appendNotes: [claimRecordText(now(), host)] });
    return { won: true };
  });
  if (!outcome.synced && outcome.notes.some((note) => note.includes("could not be reached"))) {
    throw offline(id);
  }
  return outcome.result;
}
