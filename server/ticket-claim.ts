/**
 * Claiming a Queued ticket across hosts: the claim is a CLAIM record pushed to the shared tracker, so
 * of two hosts starting the same ticket the first push wins and the other reads its claim after the
 * pull. Runs under plain `node` type stripping too: erasable TypeScript, `.ts` imports, no packages.
 */
import { claimedBy, claimRecordText } from "../shared/execution.ts";
import { createTicketStore } from "./ticket-store.ts";
import { pullThenPush } from "./ticket-sync.ts";

export type ClaimResult = { won: true } | { won: false; by: string };

/**
 * Claims the ticket for `host` on top of origin's current state. Another host's claim wins and nothing
 * is written; this host's own claim wins again. With no origin, a project that keeps tickets local or
 * origin unreachable the claim is local and pushed by a later sync: refusing would leave a single host's
 * owner stuck in Queued whenever the network is down, at the price that two hosts offline at once can
 * both claim (the later sync keeps origin's ticket and sets this host's copy aside in `.taro/unsynced`).
 */
export async function claimTicket(trackerPath: string, id: string, host: string, now: () => Date = () => new Date()): Promise<ClaimResult> {
  const store = createTicketStore(trackerPath);
  const outcome = await pullThenPush<ClaimResult>(trackerPath, async () => {
    const ticket = await store.read(id);
    const notes = ticket.notes.trim() === "" ? null : ticket.notes;
    const holder = claimedBy(notes);
    if (holder !== null && holder !== host) return { won: false, by: holder };
    if (holder === null) await store.edit(id, { appendNotes: [claimRecordText(now(), host)] });
    return { won: true };
  });
  for (const note of outcome.notes) console.warn(`[taro] ${id} claim: ${note}`);
  return outcome.result;
}
