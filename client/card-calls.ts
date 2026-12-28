/**
 * What a board card asks of the user (TR-022), each in the asker's own words (TR-045): the question
 * itself with its options, what a permission asks to do, the delivery's summary. The card draws the
 * first; answering in full happens where its context is, in the owner's chat. Pure.
 */
import { waitingOnUser } from "../shared/board";
import type { Card } from "../shared/contracts";
import { questionHoldingAccept, stillDelivering } from "../shared/delivery-end";
import { evidenceSummary } from "../shared/evidence";
import { askerPrefix } from "../shared/needs-you";
import type { StoredDecision } from "../shared/state";
import { walkOrder } from "./walk-order";

/** Why Accept did not finish (TR-109); `merged` when only the local base branch is behind (TR-110). */
export interface NotMerged {
  reason: string;
  merged: boolean;
}

export type CardCall =
  /** The first open decision in Walk me through order; `more` counts the rest. */
  | { kind: "decision"; decision: StoredDecision; more: number }
  /** Delivered and waiting for Accept / Request changes: the delivery in a line and the evidence in one (TR-021); why an earlier Accept did not merge (TR-109). */
  | { kind: "acceptance"; ready: boolean; delivered: string | null; evidence: string | null; notMerged: NotMerged | null }
  /** The owner or a subagent stopped on Paseo permission requests: who asks first (null for the owner), what, and how many wait (TR-096). */
  | { kind: "permission"; asker: string | null; title: string | null; detail: string | null; count: number };

export function cardCalls(card: Card): CardCall[] {
  const calls: CardCall[] = [];
  // One the owner went on with by default after approval (TR-263) is answered in the ticket chat, not called for here.
  const open = walkOrder(waitingOnUser(card.decisions).filter((decision) => decision.status === "open"));
  const first = open[0];
  if (first !== undefined) calls.push({ kind: "decision", decision: first, more: open.length - 1 });
  if (offersAcceptance(card)) {
    calls.push({ kind: "acceptance", ready: acceptanceReady(card), delivered: card.delivered, evidence: card.evidence === null ? null : evidenceSummary(card.evidence), notMerged: card.notMerged === null ? null : { reason: card.notMerged.reason, merged: card.notMerged.merged } });
  }
  const ask = card.permission;
  if (ask !== null) calls.push({ kind: "permission", asker: askerPrefix(ask.role), title: ask.title, detail: ask.detail, count: Math.max(ask.count, 1) });
  return calls;
}

/**
 * Whether the delivery is offered for Accept or Request changes: one test for the board card and the
 * owner's chat, so they cannot disagree. Once accepted, nothing is left to press. An owner question still open is answered first
 * (TR-146), and an owner still in its turn finishes it first (TR-153).
 */
export function offersAcceptance(card: Pick<Card, "status" | "owner" | "accepted" | "decisions" | "pause"> & { ownerElsewhere?: string | null }): boolean {
  // No live owner is no reason to hold Accept back (TR-322): the plugin merges it, and Request changes starts a fresh owner.
  return card.status === "Awaiting acceptance" && card.pause?.state !== "paused" && (card.ownerElsewhere ?? null) === null && card.accepted === null && questionHoldingAccept(card.decisions) === null && !stillDelivering(card.status, card.owner?.status ?? null);
}

/** An acceptance's readiness in words. */
export function readinessText(ready: boolean): string {
  return ready ? "Ready to accept" : "Not ready to accept";
}

/** How a permission call reads when it cannot say what is asked. */
export function waitingOnPermissions(count: number): string {
  return count === 1 ? "Waiting on a permission" : `Waiting on ${count} permissions`;
}

/**
 * Whether Accept may be offered: incomplete evidence withholds it (the server refuses it too). One
 * test for the card's wording and icon and the composer row's Accept, so they cannot disagree.
 */
export function acceptanceReady(card: Pick<Card, "evidence"> & { deliveryMissing?: string | null }): boolean {
  return (card.evidence === null || card.evidence.complete) && (card.deliveryMissing ?? null) === null;
}

/** The line under a held Accept card (TR-254): why Accept waits; null when nothing holds it. */
export function heldAcceptNote(card: { deliveryMissing?: string | null }): string | null {
  return card.deliveryMissing == null ? null : `Accept waits: ${card.deliveryMissing}.`;
}

/** The link that opens the call where it is answered in full. */
export function callAction(call: CardCall): string {
  return call.kind === "decision" ? "Answer" : call.kind === "acceptance" && call.ready ? "Request changes" : "Review";
}
