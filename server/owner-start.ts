/**
 * The plugin, not the owner, moves a ticket out of Queued (TR-173): at the first turn start it sees of
 * each owner, whoever started it (the manager's dispatch, Resume, an Accept takeover).
 */
import { ownerStartedRecord, startsPlanning } from "../shared/owner-start";
import { fetchLiveAgent } from "./agents";
import type { PaseoApi } from "./host-types";
import { thisHostName } from "./host-setting";
import { projectPaths } from "./projects";
import { claimTicket } from "./ticket-claim";
import { identityFromLabels } from "./supervision";
import { createTicketStore, TicketNotFound } from "./ticket-store";
import { startPlanning } from "./tickets";

/** Agents already looked at since the plugin loaded: a ticket moves once, at its owner's first turn. */
const looked = new Set<string>();

/** Sets the owner's Queued ticket Planning; the ticket id when it moved, null otherwise. */
export async function markOwnerStarted(paseo: PaseoApi, agentId: string, now: () => Date = () => new Date()): Promise<string | null> {
  if (looked.has(agentId)) return null;
  const live = await fetchLiveAgent(paseo, agentId);
  // Unreadable now: the next turn start looks again.
  if (live === null) return null;
  looked.add(agentId);
  const identity = identityFromLabels(live.labels, live.title ?? null);
  if (identity === null || identity.role !== "owner" || identity.ticket === null) return null;
  try {
    const tracker = (await projectPaths(identity.project)).tracker;
    // Only a Queued ticket is claimed: a resumed owner past Planning has been claimed or released already.
    if (!startsPlanning(await createTicketStore(tracker).read(identity.ticket))) return null;
    // The ticket's start is a claim on the shared tracker: another host's claim leaves it Queued, reading "Claimed by <host>".
    const claim = await claimTicket(tracker, identity.ticket, await thisHostName(), now);
    if (!claim.won) {
      console.warn(`[taro] ${identity.ticket}: claimed by ${claim.by}; this host's owner ${agentId} did not start it`);
      // Left running it would work a ticket another host owns; the ticket stays Queued.
      await paseo.agents.ref(agentId).archive().catch((error: unknown) => console.warn(`[taro] ${identity.ticket}: could not archive owner ${agentId} after a lost claim: ${error instanceof Error ? error.message : String(error)}`));
      return null;
    }
    return (await startPlanning(tracker, identity.ticket, ownerStartedRecord(now().toISOString(), agentId))) ? identity.ticket : null;
  } catch (error) {
    // A ticket the tracker does not hold will not appear; anything else may pass by the next turn.
    if (error instanceof TicketNotFound) return null;
    looked.delete(agentId);
    throw error;
  }
}

/** An archived agent is forgotten. */
export function forgetOwnerStart(agentId: string): void {
  looked.delete(agentId);
}
