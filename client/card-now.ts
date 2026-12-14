/**
 * What a board card says is happening now (TR-026, TR-031): the first of why it stalled, what it asks
 * of you, that it was accepted and is merging, where a teammate's owner runs, the subagent the owner
 * waits on, a child's parent owner (TR-178), what the running owner is doing (TR-080), what a queued
 * ticket waits on (TR-138), or the idle owner's last status line or newer milestone. Each is a headline
 * read whole (it wraps, never cut mid-fact), a muted detail under it, and for an ask the action that
 * opens it. Pure.
 */
import type { Card } from "../shared/contracts";
import { stillDelivering } from "../shared/delivery-end";
import { PAUSE_HANDOFF_TIMEOUT_MS, type PauseView } from "../shared/pause";
import type { QueuedSlot, QueuedWait } from "../shared/queued-wait";
import { isHigh } from "../shared/recovery";
import { questionsOf, type StatusState } from "../shared/reports";
import type { StoredDecision } from "../shared/state";
import { callAction, cardCalls, readinessText, waitingOnPermissions, type CardCall } from "./card-calls";
import type { BackgroundWait } from "../shared/background-work";
import { formatDuration, formatTokenCount, pullRequestNumberLabel, relativeTime } from "./format";
import { waitingOn } from "./pane-agents";

interface Lines {
  headline: string;
  /** Muted, under the headline: evidence, what is missing, more asks, how long ago. */
  detail: string | null;
}

export type NowLine =
  | ({ kind: "stalled" } & Lines)
  | ({ kind: "pause"; state: PauseView["state"] } & Lines)
  | ({ kind: "call"; call: CardCall; action: string } & Lines)
  | ({ kind: "queued" } & Lines)
  | ({ kind: "accepted" } & Lines)
  | ({ kind: "elsewhere" } & Lines)
  | ({ kind: "subagent" } & Lines)
  | ({ kind: "background" } & Lines)
  | ({ kind: "parent-owner" } & Lines)
  | ({ kind: "working" } & Lines)
  | ({ kind: "milestone" } & Lines)
  | ({ kind: "status"; state: StatusState } & Lines);

export function cardNowLine(card: Card, now: number): NowLine | null {
  if (card.column === "stalled") return { kind: "stalled", ...stalledLines(card, now) };
  if (card.pause !== null) return { kind: "pause", state: card.pause.state, ...pauseLines(card.pause, now) };
  const calls = cardCalls(card);
  const first = calls[0];
  if (first !== undefined) return { kind: "call", call: first, action: callAction(first), ...callLines(first, calls.slice(1), now) };
  if (card.accepted !== null) {
    return {
      kind: "accepted",
      headline: card.accepted.merging === null ? "Accepted · closing the ticket" : `Accepted · merging ${card.accepted.merging}`,
      detail: ago(card.accepted.at, now),
    };
  }
  // Not started: a child's status line is its parent owner's, about other work. What it waits on is its own (TR-138).
  if (card.column === "queued") return card.queuedWait === null ? null : { kind: "queued", ...queuedWaitLines(card.queuedWait) };
  if (card.ownerElsewhere !== null) return { kind: "elsewhere", headline: `Owner runs on ${card.ownerElsewhere}`, detail: null };
  const owner = card.owner;
  // The delivering turn is not over (TR-153): the acceptance waits for its message, so the card says so instead.
  if (owner !== null && stillDelivering(card.status, owner.status)) return { kind: "working", ...deliveringLines(card, owner.turnStartedAt, now) };
  const waiting = waitingOn(card, now);
  if (waiting !== null) {
    const parts = [waiting.running === null ? null : `running ${waiting.running}`, waiting.more > 0 ? `${waiting.more} more running` : null];
    return { kind: "subagent", headline: waiting.text, detail: joined(parts) };
  }
  // A child has no owner of its own (decision 32): the owner's turn and status line are its parent card's (TR-178).
  if (card.parent !== null) return childLine(card, now);
  const running = owner !== null && (owner.status === "running" || owner.status === "initializing");
  // A mid-turn owner is doing something newer than the wait, which then only joins its detail; an idle one is waiting on it (TR-306).
  if (card.backgroundWait !== null && !running) return { kind: "background", ...backgroundLines(card.backgroundWait, now) };
  if (running) {
    const lines = workingLines(card, owner.turnStartedAt, now);
    return { kind: "working", headline: lines.headline, detail: joined([lines.detail, card.backgroundWait === null ? null : `${backgroundTitle(card.backgroundWait).toLowerCase()} ${backgroundRunning(card.backgroundWait, now)}`]) };
  }
  return restingLine(card, now);
}

function backgroundTitle(wait: BackgroundWait): string {
  return wait.kind === "command" ? "Waiting on a background command" : wait.kind === "monitor" ? "Waiting on a monitor" : "Waiting on a background task";
}

function backgroundRunning(wait: BackgroundWait, now: number): string {
  const started = Date.parse(wait.since);
  return Number.isFinite(started) ? `running ${formatDuration(Math.max(0, now - started))}` : "running";
}

/** The owner waits on its own background command or Monitor (TR-306): what it is, how long it has run, how many more. */
function backgroundLines(wait: BackgroundWait, now: number): Lines {
  return { headline: backgroundTitle(wait), detail: joined([wait.what, backgroundRunning(wait, now), wait.more > 0 ? `${wait.more} more running` : null]) };
}

/**
 * Mid-turn (TR-080): the end-of-turn status is the previous turn's, so the line is this turn's newest
 * milestone, else the latest tool call, else plain "Working", with its age.
 */
function workingLines(card: Card, turnStartedAt: string | null, now: number): Lines {
  // Without the turn's start, the previous turn ended no earlier than its status line.
  const since = turnStartedAt ?? card.lastStatus?.at ?? null;
  const milestone = card.latestMilestone;
  const milestoneNow = milestone !== null && milestone.time !== null && notBefore(milestone.time, since) ? { text: milestone.text, at: milestone.time } : null;
  const activity = card.activity !== null && notBefore(card.activity.at, since) ? card.activity : null;
  if (milestoneNow !== null) return { headline: capitalised(milestoneNow.text), detail: joined(["Working", ago(milestoneNow.at, now), activity === null ? null : `now ${activity.text}`]) };
  if (activity !== null) return { headline: capitalised(activity.text), detail: joined(["Working", ago(activity.at, now)]) };
  const started = turnStartedAt === null ? null : ago(turnStartedAt, now);
  return { headline: "Working", detail: started === null ? null : `started ${started}` };
}

/** The owner's turn on a delivered ticket (TR-153): "Delivering…", with this turn's latest tool call, else when the turn started. */
function deliveringLines(card: Card, turnStartedAt: string | null, now: number): Lines {
  const since = turnStartedAt ?? card.lastStatus?.at ?? null;
  const activity = card.activity !== null && notBefore(card.activity.at, since) ? card.activity : null;
  if (activity !== null) return { headline: "Delivering…", detail: joined([capitalised(activity.text), ago(activity.at, now)]) };
  const started = turnStartedAt === null ? null : ago(turnStartedAt, now);
  return { headline: "Delivering…", detail: started === null ? null : `started ${started}` };
}

/**
 * A child with no subagent running (TR-178): under way, it is with its parent's owner, with the child's
 * own newest milestone under it; otherwise nothing, as every line it could borrow is the parent's.
 */
function childLine(card: Card, now: number): NowLine | null {
  if (card.column !== "working" || card.owner === null || card.parent === null) return null;
  const milestone = card.latestMilestone;
  const own = milestone === null || milestone.time === null ? null : joined([capitalised(milestone.text), ago(milestone.time, now)]);
  return { kind: "parent-owner", headline: `With ${card.parent}'s owner`, detail: own ?? "no subagent running" };
}

/** Idle: the last status line, unless a milestone written after it says something newer. */
function restingLine(card: Card, now: number): NowLine | null {
  const last = card.lastStatus;
  const milestone = card.latestMilestone;
  const newer = milestone !== null && milestone.time !== null && (last === null || after(milestone.time, last.at)) ? milestone : null;
  if (newer !== null && newer.time !== null) return { kind: "milestone", headline: capitalised(newer.text), detail: joined(["Idle", ago(newer.time, now)]) };
  if (last !== null) return { kind: "status", state: last.state, headline: capitalised(last.text), detail: joined([capitalised(last.state), ago(last.at, now)]) };
  return null;
}

// Milestones are stamped in whole minutes, so times compare by the minute: a milestone stamped in the
// minute a turn started belongs to that turn, one stamped in the minute a status was given does not
// replace it.
function minuteOf(iso: string): number {
  const at = Date.parse(iso);
  return Number.isNaN(at) ? Number.NaN : Math.floor(at / 60_000);
}

function notBefore(at: string, since: string | null): boolean {
  return since === null || minuteOf(at) >= minuteOf(since);
}

function after(at: string, than: string): boolean {
  return minuteOf(at) > minuteOf(than);
}

function callLines(call: CardCall, others: readonly CardCall[], now: number): Lines {
  // Other asks beside the first, counted or named in a few words: the card shows only the first.
  const also = others.map((other) =>
    other.kind === "decision"
      ? `${other.more + 1} more question${other.more === 0 ? "" : "s"}`
      : other.kind === "acceptance"
        ? `also ${lowercased(readinessText(other.ready))}`
        : `also ${lowercased(waitingOnPermissions(other.count))}`,
  );
  if (call.kind === "decision") {
    const more = call.more > 0 ? `${call.more} more question${call.more === 1 ? "" : "s"}` : null;
    // A card asking several questions (TR-207) says how many; its pills under the line name them.
    const several = questionsOf(call.decision).length;
    return { headline: several > 1 ? `${several} questions for you` : call.decision.question, detail: joined([questionContext(call.decision, now), more, ...also]) };
  }
  if (call.kind === "acceptance") {
    const readiness = readinessText(call.ready);
    // Accepted once and not merged (TR-109): why is what the user must act on before accepting again.
    if (call.notMerged !== null) return { headline: notMergedText(call.notMerged), detail: joined([call.delivered, readiness, call.evidence, ...also]) };
    // Incomplete evidence names what is missing, which is what holds Accept back.
    return call.delivered === null ? { headline: readiness, detail: joined([call.evidence, ...also]) } : { headline: call.delivered, detail: joined([readiness, call.evidence, ...also]) };
  }
  const more = call.count > 1 ? `${call.count - 1} more permission${call.count === 2 ? "" : "s"}` : null;
  if (call.title === null) return { headline: waitingOnPermissions(call.count), detail: joined(also) };
  return { headline: call.asker === null ? call.title : `${call.asker}: ${call.title}`, detail: joined([call.detail, more, ...also]) };
}

/**
 * What a Queued ticket waits on (TR-138): the tickets first, each with its status, so cards queued behind
 * the same one read alike whether by a dependency or by the manager's HOLD; why under it. With neither,
 * the owner slot or threads it waits for (TR-142).
 */
export function queuedWaitLines(wait: QueuedWait): Lines {
  if (wait.claimedBy !== null) return { headline: `Claimed by ${wait.claimedBy}`, detail: null };
  if (wait.needsHost !== null) return { headline: `Needs host-${wait.needsHost}`, detail: null };
  if (wait.slot !== null && wait.dependencies.length === 0 && wait.hold === null) return queuedSlotLines(wait.slot);
  if (wait.on.length === 0) return { headline: "Held by the manager", detail: wait.hold === null ? null : capitalised(wait.hold) };
  // Ids only, once: the status of each is in the ticket view, and a long list is a count (TR-247).
  const named = wait.on.length <= WAIT_NAMED_LIMIT ? wait.on.map((ticket) => ticket.id).join(", ") : `${wait.on.length} tickets`;
  return { headline: `Waits on ${named}`, detail: wait.hold === null ? null : `Held: ${wait.hold}` };
}

/** Most tickets a Queued card names; more are counted. */
const WAIT_NAMED_LIMIT = 3;

/**
 * A startable ticket's wait (TR-142): every slot taken, else threads too high to start an owner, else a
 * free slot, which only a live manager fills. With more startable tickets than free slots it says so
 * rather than guess the manager's pick.
 */
function queuedSlotLines(slot: QueuedSlot): Lines {
  const running = slot.running.length;
  const owners = `${running} of ${slot.cap} owner${slot.cap === 1 ? "" : "s"} running`;
  const threadsHigh = slot.threads !== null && isHigh(slot.threads);
  const threads = slot.threads === null ? null : `${slot.threads.current} of ${slot.threads.max} threads in use`;
  if (running >= slot.cap) return { headline: "Waits for an owner slot", detail: joined([running === 0 ? owners : `${owners}: ${slot.running.join(", ")}`, threadsHigh ? threads : null]) };
  if (threadsHigh) return { headline: "Waits for host threads to free up", detail: joined([threads, owners]) };
  const free = slot.cap - running;
  if (!slot.managerRunning) return { headline: "An owner slot is free: no manager is running to start it", detail: joined([owners, slot.startable > free ? `${slot.startable} ready for ${free} slot${free === 1 ? "" : "s"}` : null]) };
  if (slot.startable <= free) return { headline: "An owner slot is free: the manager starts it next", detail: owners };
  return { headline: "An owner slot is free", detail: joined([owners, `${slot.startable} ready for ${free} slot${free === 1 ? "" : "s"}`]) };
}

/** Why an accepted delivery did not merge (TR-109), or merged without the local base branch following it (TR-110), as the card's headline. */
export function notMergedText(notMerged: { reason: string; merged: boolean }): string {
  return notMerged.merged ? `Merged; the local base branch was not updated: ${notMerged.reason}` : `Not merged: ${notMerged.reason}`;
}

/** What a question card says under the question: whether it blocks and how long ago it was asked (TR-045). */
export function questionContext(decision: Pick<StoredDecision, "blocking" | "askedAt">, now: number): string | null {
  const asked = ago(decision.askedAt, now);
  return joined([decision.blocking ? "Blocking" : null, asked === null ? null : `asked ${asked}`]);
}

/** The phase a badge shows: the ticket's status, except that one parked before it started is not queued (TR-166). */
export function phaseOf(ticket: { status: string; pause: PauseView | null }): string {
  return ticket.pause?.state === "paused" && ticket.pause.notStarted ? "Not started" : ticket.status;
}

/** Parking, parked or queued to resume (TR-088, TR-166): what happens next, and since when. */
function pauseLines(pause: PauseView, now: number): Lines {
  const since = pause.since === null ? null : ago(pause.since, now);
  if (pause.state === "pausing") {
    return { headline: "Parking: the owner is writing its handoff", detail: joined([since === null ? null : `asked ${since}`, `parks without one after ${PAUSE_HANDOFF_TIMEOUT_MS / 60_000} min`]) };
  }
  if (pause.state === "queued-to-resume") return { headline: "Queued to resume", detail: joined(["a fresh owner starts when a slot frees", since === null ? null : `Resume pressed ${since}`]) };
  return {
    headline: "Parked by you",
    detail: joined([since, resumesFrom(pause)]),
  };
}

/** What Resume does for a parked ticket: back to the queue when it never started (TR-166), else a fresh owner from what the owner left. */
function resumesFrom(pause: PauseView): string {
  if (pause.awaiting === true) return "Resume brings the Accept card back";
  if (pause.notStarted) return "not started: Resume puts it back in Queued";
  return pause.withoutHandoff ? "no handoff: resumes from the latest milestone" : "resumes from its handoff";
}

/** The ticket view's pause row: its label says the state, so the value does not say it again. */
export function pauseRow(pause: PauseView, now: number): { label: string; value: string } {
  const since = pause.since === null ? null : ago(pause.since, now);
  if (pause.state === "pausing") {
    return { label: "Parking:", value: joined(["the owner is writing its handoff", since === null ? null : `asked ${since}`, `parks without one after ${PAUSE_HANDOFF_TIMEOUT_MS / 60_000} min`]) ?? "" };
  }
  if (pause.state === "queued-to-resume") {
    return { label: "Resuming:", value: joined(["queued: a fresh owner starts when a slot frees", since === null ? null : `Resume pressed ${since}`]) ?? "" };
  }
  return { label: "Parked:", value: joined(["by you", since, resumesFrom(pause)]) ?? "" };
}

/** Why a stalled card stopped, from the plugin's reason or else from the owner's Paseo status and last words. */
function stalledLines(card: Card, now: number): Lines {
  const last = card.lastStatus;
  const when = last === null ? null : ago(last.at, now);
  if (card.stalledReason !== null) return { headline: card.stalledReason, detail: when };
  if (card.owner === null) return { headline: "No owner is running", detail: null };
  if (card.owner.status === "error") return { headline: "The owner stopped with an error", detail: when };
  if (card.owner.status === "closed") return { headline: "The owner was closed", detail: when };
  if (last !== null && last.state === "failed") return { headline: `Failed: ${last.text}`, detail: when };
  return { headline: "Still idle after a nudge", detail: last === null ? null : joined([`Last said: ${last.text}`, when]) };
}

export function joined(parts: readonly (string | null)[]): string | null {
  const kept = parts.filter((part): part is string => part !== null && part !== "");
  return kept.length === 0 ? null : kept.join(" · ");
}

function ago(at: string, now: number): string | null {
  const text = relativeTime(at, now);
  return text === "" ? null : text;
}

function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function lowercased(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/**
 * The card's muted footer, in order: complexity, investigation, context, subagents (where a teammate's
 * owner runs is the now line).
 * A child's owner is its parent's, so its context stays on the parent's card.
 */
/** A no-break space before each dot: a wrapped meta line never starts with "·" (TR-095). */
export const FOOTER_SEPARATOR = "\u00a0· ";

/**
 * The footer: the meta parts joined, ending with the dot before the PR mark when there is one (so a mark
 * wrapped onto its own line does not start with it), then the PR mark's "PR #N" (null without a PR).
 */
export function cardFooterLine(card: Card): { meta: string; pullRequest: string | null } {
  const parts = cardFooterParts(card);
  const pullRequest = card.pullRequest === null ? null : pullRequestNumberLabel(card.pullRequest);
  return { meta: parts.join(FOOTER_SEPARATOR) + (parts.length > 0 && pullRequest !== null ? FOOTER_SEPARATOR.trimEnd() : ""), pullRequest };
}

export function cardFooterParts(card: Card): string[] {
  const parts: string[] = [];
  if (card.complexity !== null) parts.push(card.complexity);
  if (card.investigation) parts.push("investigation");
  const used = card.parent === null ? (card.owner?.contextUsedTokens ?? null) : null;
  if (used !== null) parts.push(`context ${formatTokenCount(used)}`);
  if (card.subagents.length > 0) parts.push(`${card.subagents.length} subagent${card.subagents.length === 1 ? "" : "s"}`);
  return parts;
}
