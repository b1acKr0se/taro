/**
 * What the user does from the Taro screen: answer a decision, accept or
 * request changes, nudge, compact or relaunch an owner (decisions 28, 30, 34).
 * Plus releasing a Done ticket's agents and workspaces (TR-024), the manager's wake-up for
 * tickets whose dependencies cleared, and the queue check (TR-062): the plugin's own recount in
 * every wake-up, a wake-up for a ticket filed while a slot is free or an idle manager with a
 * startable ticket, and the escalation ladder when the manager still does not dispatch.
 */
import { randomUUID } from "node:crypto";
import { hostname } from "node:os";

import { carriedSlot } from "../shared/chat-queue";
import { answerWords, severalAnswers, type QuestionAnswer } from "../shared/decision-answers";
import { SCOPE_APPROVAL } from "../shared/decision-view";
import { questionHoldingAccept } from "../shared/delivery-end";
import { doneTicketOf, planRelease } from "../shared/done-release";
import { EXTERNAL_HOST_LABEL, externalHostRefusal, isExternalHostTicket, otherHostRefusal } from "../shared/external-host";
import { hostName, sameHost } from "../shared/host-name";
import { acceptanceText, handoffText, ownerIsWarm, type AcceptOutcome, type Handover } from "../shared/accept-merge";
import { acceptanceMerge, acceptedRecord, acceptedRecordText, claimedBy, deliveryMissing, executionBranch, executionMachine, executionWorkspace, localMergeInstruction, pluginAcceptPending, pullRequestMergeInstruction, pullRequestUrl, reviewHead, followUpHeads } from "../shared/execution";
import { ownerRelaunchedText, ownerRelaunchFailedText, ticketsWithClosedOwner } from "../shared/closed-owner";
import { dependsOn, holdsSlot, shouldWakeManager, statusChanges, withRecordedStatuses, type StatusChange } from "../shared/owner-cap";
import {
  handoffSincePauseRequest,
  PAUSE_HANDOFF_TIMEOUT_MS,
  pausedAgainHoldText,
  pausedByTaro,
  pausedHold,
  parkedWhileAwaiting,
  parkedAwaitingHoldText,
  unparkedAwaitingReleaseText,
  pausedHoldText,
  parkedUnstartedHoldText,
  parksBeforeStart,
  dispatchPending,
  pauseProgress,
  pauseRefusal,
  pauseRequestedAt,
  pauseView,
  queuedToResume,
  resumedReleaseText,
  unparkedRecordText,
  resumeRefusal,
  resumesNow,
  type PauseProgress,
} from "../shared/pause";
import {
  emptyQueueWatch,
  managerCondition,
  type ManagerCondition,
  holdReason,
  markRestarted,
  alertRaisedAt,
  markWoken,
  newlyAlerted,
  newlyWithheld,
  newlyQueuedStartable,
  queuedAlerts,
  queuedTickets,
  recount,
  recountFields,
  restartDue,
  shouldWakeIdleManager,
  situationKey,
  trackQueue,
  type QueueWatch,
  type QueuedTicket,
  type Recount,
} from "../shared/queue-check";
import { hasHeadroom, type BoardAlert } from "../shared/recovery";
import { refusedMessage } from "../shared/refused-commands";
import { reopenRound, roundBranch } from "../shared/reopen";
import { specChangeRefusal } from "../shared/spec-change";
import { questionsOf } from "../shared/reports";
import { carriedQuestionLines, dismissDecision, parseTrackerKey, questionsToCarry } from "../shared/state";
import { TARO_LABELS, TICKET_STATUSES, type ProjectConfig } from "../shared/project";
import { acceptLocalBranch, acceptPullRequest } from "./accept-merge";
import { fetchLiveAgent, isAgentGone, isMidTurn, listTaroAgents, projectAgents, projectArchivedAgents } from "./agents";
import { markRestedOwners } from "./rested-owners";
import { stopAgent } from "./cli";
import { taroEnvironment } from "./environment";
import { requireCompleteEvidence } from "./evidence";
import { readHeadroom } from "./headroom";
import type { PaseoAgent, PaseoApi } from "./host-types";
import { restartManager, tellManager } from "./manager";
import { bypassModeId } from "./models";
import { TEMPLATES, message, skillDirectory } from "./package-files";
import { listProjectConfigs, projectPaths, requireProjectConfig } from "./projects";
import { thisHostName } from "./host-setting";
import { runCommand } from "./process";
import { serialized } from "./serialize";
import { sendFromPlugin, sendUserAnswer, sendWithoutInterrupting } from "./send";
import { hasAttachments, sendWithAttachments, type Attachments } from "./uploads";
import type { ChatQueue } from "./chat-queue";
import type { Recovery } from "./recovery";
import type { PluginState } from "./state";
import { identityFromLabels, lastHumanMessageAt, managerHandoffPath, type Supervisor } from "./supervision";
import { answerTrackerCard, appendTicketNote, closeRound as closeRoundRecord, closeTicket, listTickets, recordChangesRequested, reopenTicket as reopenTicketRecord, viewTicket, withdrawTrackerCard, type TicketDetail, type TicketSummary } from "./tickets";
import { usageReading, type Stats } from "./stats";
import { isStopping, reportFailure } from "./stopping";
import type { TrackerWatch } from "./tracker-watch";
import { stopOwnerDaemons, stopTicketDaemons } from "./test-daemon-cleanup";

/** A workspace archive that took longer is logged with its duration: Paseo's usual is a few seconds. */
const SLOW_WORKSPACE_ARCHIVE_MS = 30_000;
/** Paseo sets no time limit on a workspace archive; past this the plugin stops waiting for one, so the project's next ones are not held for good. */
const WORKSPACE_ARCHIVE_LIMIT_MS = 10 * 60_000;

export class Actions {
  /** Last seen status per project and ticket, to notice transitions to Done; on disk once acted on (TR-043). */
  private readonly lastStatuses = new Map<string, Map<string, string>>();
  /**
   * Per project, the tickets the last pass found Done, whether or not their wake-up went out: a
   * wake-up retried later (no live manager) must not hold up the release of their agents (TR-147).
   */
  private readonly doneTickets = new Map<string, ReadonlySet<string>>();
  /**
   * Per project, the tickets whose wake-up is held until threads allow, with the status each had
   * before: stored in place of the new one until the wake-up went out, so a reload repeats it.
   */
  private readonly undelivered = new Map<string, Map<string, string | undefined>>();
  /** Per project, tickets first seen in a pass whose wake-up failed: the next pass must see them as new, whatever the stats hold. */
  private readonly firstSeenRetrying = new Map<string, Set<string>>();
  /** The release running per project, so two never archive the same agents at once. */
  private readonly releasing = new Map<string, Promise<void>>();
  /** Agents already archived here: Paseo may still list one for a moment after archiving it. */
  private readonly released = new Set<string>();
  /** The workspace archives running per project, in the background (`archiveWorkspacesLater`). */
  private readonly workspaceArchives = new Map<string, Promise<void>>();
  /** Per project, workspaces whose archive failed or got no answer, each with its test for an agent archived here: tried once more with the next ones. */
  private readonly workspacesToRetry = new Map<string, Map<string, (agentId: string) => boolean>>();
  /** Projects with a wake-up that did not go out: the minute check repeats their pass, as no tracker commit may follow for hours (TR-329). */
  private readonly wakeRetries = new Set<string>();
  /** Tickets (`project:ticket`) whose owner is being replaced: the old one's archive frees no slot, as the new one takes it (TR-245). */
  private readonly replacing = new Set<string>();
  /** The escalation ladder per project (TR-062); in memory, so a reload starts it again. */
  private readonly queues = new Map<string, QueueWatch>();
  /** The manager's condition per project at the last minute check, which the queued alert's text follows. */
  private readonly managerConditions = new Map<string, ManagerCondition>();
  /** Queued tickets' dependencies and notes, read again only when the ticket changes. */
  private readonly queuedDetails = new Map<string, { updatedAt: string; ticket: QueuedTicket }>();
  private checkingQueues = false;
  /** Under-way tickets' notes, read again only when the ticket changes, for pauses and queued resumes (TR-088). */
  private readonly pauseNotes = new Map<string, { updatedAt: string; notes: string | null }>();
  /** Accepts the plugin is running (TR-141), by project and ticket. */
  private readonly accepting = new Map<string, Promise<void>>();
  /**
   * An Accept or a Request changes still in its checks, by project and ticket, and decisions being answered (TR-191): claimed
   * before the first await, so a second press from another surface in the same instant is refused rather than run alongside.
   */
  private readonly ticketCalls = new Map<string, "accept" | "changes">();
  private readonly answering = new Set<string>();
  /** Projects whose stored ladder was merged in since the start. */
  private readonly ladderLoaded = new Set<string>();

  constructor(
    private readonly state: PluginState,
    private readonly supervisor: Supervisor,
    private readonly trackers: TrackerWatch,
    private readonly stats: Stats,
    private readonly recovery: Recovery,
    /** Without one (tests of other paths), a chat message is sent at once, as before TR-171. */
    private readonly queue: ChatQueue | null = null,
  ) {}

  /** A ticket whose owner runs on another host is worked there: a button here would change a record that host's owner is writing. */
  private async refuseOtherHost(project: string, ticket: string): Promise<void> {
    let owner: string | null;
    try {
      const { implementationNotes } = await viewTicket((await projectPaths(project)).tracker, ticket);
      owner = executionMachine(implementationNotes);
    } catch {
      // An unreadable or missing ticket is the action's own error to report.
      return;
    }
    if (owner !== null && !sameHost(owner, await thisHostName(), hostname())) throw new Error(otherHostRefusal(ticket, hostName(owner, null)));
  }

  /** The same refusal for a question that belongs to a ticket: a tracker card by its key, an open decision by its record. */
  private async refuseOtherHostDecision(key: string, tracker: { project: string; ticket: string } | null): Promise<void> {
    if (tracker !== null) return this.refuseOtherHost(tracker.project, tracker.ticket);
    const decision = await this.state.decision(key);
    if (decision !== null && decision.ticket !== null) await this.refuseOtherHost(decision.project, decision.ticket);
  }

  async answerDecision(paseo: PaseoApi, key: string, label: string | null, text: string, from: "screen" | "tab" = "screen", answers?: QuestionAnswer[]): Promise<void> {
    if (this.answering.has(key)) throw new Error("That decision is already being answered.");
    this.answering.add(key);
    try {
      const tracker = parseTrackerKey(key);
      await this.refuseOtherHostDecision(key, tracker);
      if (tracker !== null) await answerTracker(tracker, label, text, from, answers ?? []);
      else await this.answerOpenDecision(paseo, key, label, text, from, answers ?? []);
    } finally {
      this.answering.delete(key);
    }
  }

  private async answerOpenDecision(paseo: PaseoApi, key: string, label: string | null, text: string, from: "screen" | "tab", answers: QuestionAnswer[]): Promise<void> {
    const decision = await this.state.decision(key);
    // An answered or withdrawn decision stays stored for a while; a second answer would contradict the first.
    if (decision === null || decision.status !== "open") throw new Error("That decision is no longer open.");
    // Withdrawal is final, so only Paseo's own word that the agent is gone counts, not a failed lookup.
    if (await isAgentGone(paseo, decision.agentId)) {
      await this.supervisor.withdrawDecisionsOf(decision.agentId);
      throw new Error("The agent that asked this is archived or gone, so nothing was sent; its open questions are withdrawn.");
    }
    const questions = questionsOf(decision);
    // Checked before anything is sent: a card asking several is answered whole or not at all (TR-207).
    const several = questions.length > 0 ? severalAnswers(questions, answers) : null;
    const option = several !== null || label === null ? null : decision.options.find((candidate) => candidate.label === label) ?? null;
    // Typed text goes with a chosen option (an option whose prompt ends with "…" asks for it): the prompt, then the text.
    const words = several?.message ?? answerWords(option, text);
    if (words === "") throw new Error("Type an answer or press an option.");
    // Words typed on a plan without a button are Request changes, never approval (TR-140): bare, an owner took them for one.
    const changesRequested = several === null && option === null && decision.id === SCOPE_APPROVAL;
    // Tagged as the plugin's, so this answer closes only its own decision, not the agent's others.
    await sendUserAnswer(paseo, decision.agentId, await message(changesRequested ? TEMPLATES.planChanges : TEMPLATES.answer, { text: words }));
    // A decision without a ticket is the manager's: answering it acts on a queued alert as a message would.
    if (decision.ticket === null) this.userToldManager(decision.project);
    const at = new Date().toISOString();
    // Marked answered only after the note: the note can wait on the tracker lock, and the lists drop an answered decision on
    // their next poll, which would take its card (and what the user picked on it) away while the send is still under way (TR-251).
    if (decision.ticket !== null) {
      const paths = await projectPaths(decision.project);
      const given = several !== null ? several.record : option === null ? (changesRequested ? `Request changes ("${words}")` : `"${words}"`) : `${option.label} ("${words}")`;
      await appendTicketNote(paths.tracker, decision.ticket, `ANSWER ${at} — ${decision.id}: "${decision.question}" → ${given} (the user, from ${from === "tab" ? "the agent's tab" : "the Taro screen"})`).catch(
        (error: unknown) => console.warn(`[taro] could not record the answer on ${decision.ticket}: ${error instanceof Error ? error.message : String(error)}`),
      );
    }
    await this.state.updateDecisions((decisions) => {
      const stored = decisions.find((candidate) => candidate.key === key);
      if (stored !== undefined) {
        stored.status = "answered";
        stored.answer = several === null ? { text: words, label: option?.label ?? null, at } : { text: words, label: null, at, answers: several.answers };
      }
    });
  }

  /**
   * Closes an open question without answering it (TR-239). The manager is told nothing; an owner is,
   * so it carries on instead of waiting. Marked first, so a note that fails to send leaves it closed.
   */
  async dismissDecision(paseo: PaseoApi, key: string): Promise<void> {
    if (this.answering.has(key)) throw new Error("That decision is already being answered.");
    this.answering.add(key);
    try {
      // A card asked outside Paseo is withdrawn in its ticket file; no agent is told, as none of Paseo's asked it.
      const tracker = parseTrackerKey(key);
      await this.refuseOtherHostDecision(key, tracker);
      if (tracker !== null) {
        await withdrawTrackerCard((await projectPaths(tracker.project)).tracker, tracker.ticket, tracker.cardId);
        return;
      }
      const decision = await this.state.decision(key);
      if (decision === null || decision.status !== "open") throw new Error("That decision is no longer open.");
      const at = new Date().toISOString();
      await this.state.updateDecisions((decisions) => dismissDecision(decisions, key, at));
      if (decision.ticket === null) return;
      if (!(await isAgentGone(paseo, decision.agentId))) {
        await sendFromPlugin(paseo, decision.agentId, await message(TEMPLATES.questionDismissed, { id: decision.id, question: decision.question })).catch(
          (error: unknown) => console.warn(`[taro] could not tell ${decision.agentId} its question was dismissed: ${error instanceof Error ? error.message : String(error)}`),
        );
      }
      const paths = await projectPaths(decision.project);
      await appendTicketNote(paths.tracker, decision.ticket, `DISMISSED ${at} — ${decision.id}: "${decision.question}" (the user)`).catch(
        (error: unknown) => console.warn(`[taro] could not record the dismissal on ${decision.ticket}: ${error instanceof Error ? error.message : String(error)}`),
      );
    } finally {
      this.answering.delete(key);
    }
  }

  /** A chat message: queued while the agent works (TR-171), unless it answers the agent's pending request. */
  async tellAgent(paseo: PaseoApi, agentId: string, text: string, attachments: Attachments = {}, answersRequest = false): Promise<{ queued: boolean }> {
    const words = text.trim();
    if (words === "" && !hasAttachments(attachments)) throw new Error("Say something first.");
    const refusal = refusedMessage(words);
    if (refusal !== null) throw new Error(refusal);
    const agent = await fetchLiveAgent(paseo, agentId);
    if (agent === null) throw new Error("That agent is no longer running.");
    if (this.queue !== null) return this.queue.tell(paseo, agent, words, attachments, answersRequest);
    await sendWithAttachments(paseo, agentId, words, { ...attachments, agentMidTurn: isMidTurn(agent) });
    return { queued: false };
  }

  async nudge(paseo: PaseoApi, agentId: string): Promise<void> {
    if ((await fetchLiveAgent(paseo, agentId)) === null) throw new Error("That agent is no longer running.");
    await sendFromPlugin(paseo, agentId, await message(TEMPLATES.nudge));
    const record = await this.state.agent(agentId);
    if (record !== null) {
      await this.state.updateAgent(agentId, () => record, (next) => {
        next.stallCount = 0;
        next.stalled = false;
      });
    }
  }

  async compact(paseo: PaseoApi, agentId: string): Promise<void> {
    const agent = await fetchLiveAgent(paseo, agentId);
    if (agent === null) throw new Error("That agent is no longer running.");
    if (isMidTurn(agent)) throw new Error("It is in the middle of a turn. Compact it once it is idle.");
    const identity = identityFromLabels(agent.labels, agent.title ?? null);
    if (identity === null) throw new Error("That is not a Taro agent.");
    await this.supervisor.startCompaction(paseo, agentId, identity, agent.lastUsage?.contextWindowUsedTokens ?? null, "button");
  }

  async stop(paseo: PaseoApi, agentId: string): Promise<void> {
    // Looked up first, so only a live Taro agent's full id reaches `paseo stop`, which takes a prefix or flags too.
    const agent = await fetchLiveAgent(paseo, agentId);
    if (agent === null) throw new Error("That agent is no longer running.");
    if (identityFromLabels(agent.labels, agent.title ?? null) === null) throw new Error("That is not a Taro agent.");
    await stopAgent(agent.id);
  }

  private async owners(paseo: PaseoApi, project: string, ticket: string) {
    return listTaroAgents(paseo, { [TARO_LABELS.project]: project, [TARO_LABELS.role]: "owner", [TARO_LABELS.ticket]: ticket });
  }

  /**
   * Accept (TR-141): the plugin runs the merge's fixed steps itself, so an owner idle for hours is
   * not woken to reread its whole context for a few commands. It records ACCEPTED (the card says it
   * merges) and runs the steps after answering; a surprise goes to an owner (`handOffAccept`).
   */
  async accept(paseo: PaseoApi, project: string, ticket: string): Promise<void> {
    await this.refuseOtherHost(project, ticket);
    const key = acceptKey(project, ticket);
    if (this.accepting.has(key) || this.ticketCalls.get(key) === "accept") throw new Error(`${ticket} is already being accepted.`);
    if (this.ticketCalls.get(key) === "changes") throw new Error(`${ticket}'s changes are being sent to its owner: Accept is off until they are.`);
    this.ticketCalls.set(key, "accept");
    try {
      await this.acceptChecked(paseo, project, ticket);
    } finally {
      this.ticketCalls.delete(key);
    }
  }

  private async acceptChecked(paseo: PaseoApi, project: string, ticket: string): Promise<void> {
    const config = await requireProjectConfig(project);
    const paths = await projectPaths(project);
    const detail = await viewTicket(paths.tracker, ticket);
    if (parkedWhileAwaiting(detail.implementationNotes)) throw new Error(`${ticket} is parked: resume it first.`);
    // A ticket worked outside Paseo has no Paseo owner: the user's Accept merges it all the same.
    // Nor needs a live one: the plugin runs the merge itself, and only a surprise starts a fresh owner (TR-322).
    // Nothing happens while the evidence is incomplete.
    await requireCompleteEvidence(project, ticket, detail.implementationNotes, detail.labels);
    // Nor while the owner waits on a question (TR-146): its answer may change what merges.
    const holding = questionHoldingAccept((await this.state.allDecisions()).filter((decision) => decision.project === project && decision.ticket === ticket));
    if (holding !== null) throw new Error(`${ticket}'s owner still waits on its question \`${holding.id}\`: answer it first.`);
    const plan = acceptPlan(config, detail);
    // Without the reviewed head (or the PR), nothing can merge: an owner presents it again, and the card keeps offering Accept.
    if (plan.missing !== null) {
      await this.handOffAccept(paseo, project, ticket, plan.missing, plan.instruction);
      return;
    }
    await appendTicketNote(paths.tracker, ticket, acceptedRecordText(new Date().toISOString(), plan.merging, true));
    this.startAccept(paseo, project, ticket);
  }

  /** Runs Accept's steps in the background; the card follows the records. Only one per ticket at a time. */
  private startAccept(paseo: PaseoApi, project: string, ticket: string): void {
    const key = acceptKey(project, ticket);
    if (this.accepting.has(key)) return;
    const run = this.runAccept(paseo, project, ticket)
      .catch((error: unknown) => reportFailure(`[taro] ${project}: accepting ${ticket} failed:`, error))
      .finally(() => this.accepting.delete(key));
    this.accepting.set(key, run);
  }

  /** For tests: the Accept running for the ticket, if any. */
  acceptRunning(project: string, ticket: string): Promise<void> | undefined {
    return this.accepting.get(acceptKey(project, ticket));
  }

  private async runAccept(paseo: PaseoApi, project: string, ticket: string): Promise<void> {
    const config = await requireProjectConfig(project);
    const paths = await projectPaths(project);
    const detail = await viewTicket(paths.tracker, ticket);
    const plan = acceptPlan(config, detail);
    const at = () => new Date().toISOString();
    const common = { run: runCommand, ticket, at, baseBranch: config.baseBranch, repoPath: config.repoPath };
    const head = reviewHead(detail.implementationNotes);
    const url = pullRequestUrl(detail.implementationNotes, detail.finalSummary);
    let outcome: AcceptOutcome;
    try {
      if (plan.merging === null) outcome = { kind: "done", acceptance: acceptanceText(at(), ticket, detail.labels.includes("investigation") ? "An investigation: nothing to merge" : "Not merged: the project does not merge on Accept", "none") };
      else if (head === null) outcome = { kind: "surprise", found: "the ticket records no review-head" };
      else if (config.delivery === "pull-request")
        outcome = url === null ? { kind: "surprise", found: "the ticket records no PR URL" } : await acceptPullRequest({ ...common, url, head, method: config.mergeMethod, followUpHeads: followUpHeads(detail.implementationNotes) });
      else {
        const recorded = executionBranch(detail.implementationNotes);
        // A reopened round works on its own branch (TR-229); the first round's is merged and may be gone.
        const fallback = roundBranch(ticket, reopenRound(detail.implementationNotes));
        outcome = await acceptLocalBranch({ ...common, head, branches: recorded === null || recorded === fallback ? [fallback] : [recorded, fallback] });
      }
    } catch (error) {
      outcome = { kind: "surprise", found: error instanceof Error ? error.message : String(error) };
    }
    // A stop refuses new commands, which would read as failures: record nothing, so the next start resumes the steps.
    if (isStopping()) {
      console.log(`[taro] ${project}: Accept on ${ticket} cut off by the stop; it resumes at start`);
      return;
    }
    if (outcome.kind === "done") await closeTicket(paths.tracker, ticket, outcome.acceptance);
    else if (outcome.kind === "not-merged") await appendTicketNote(paths.tracker, ticket, `NOT-MERGED ${at()} — ${outcome.reason}`);
    else await this.handOffAccept(paseo, project, ticket, outcome.found, plan.instruction);
    console.log(`[taro] ${project}: Accept on ${ticket} ended ${outcome.kind}`);
  }

  /**
   * A surprise on Accept goes to an owner with today's instruction. The current owner takes it while
   * its prompt cache is surely warm (mid-turn, or its last turn ended under five minutes ago);
   * otherwise a fresh owner starts in the same worktree and reads the ticket, not the old chat.
   */
  private async handOffAccept(paseo: PaseoApi, project: string, ticket: string, found: string, mergeInstruction: string): Promise<void> {
    const paths = await projectPaths(project);
    // Worked outside Paseo: no Paseo owner is handed the surprise; the record says what stopped the merge, for whoever works it.
    if (isExternalHostTicket(await viewTicket(paths.tracker, ticket))) {
      await appendTicketNote(paths.tracker, ticket, `NOT-MERGED ${new Date().toISOString()} — ${found}; the ticket is worked outside Paseo (${EXTERNAL_HOST_LABEL}), so no Paseo owner was handed it`);
      return;
    }
    const owner = (await this.owners(paseo, project, ticket)).sort((left, right) => Number(left.status === "closed") - Number(right.status === "closed") || right.updatedAt.localeCompare(left.updatedAt))[0];
    // No owner alive or resting (archived): a fresh one takes the surprise, as after a cold one (TR-322).
    if (owner === undefined) {
      const fresh = await this.relaunchOwner(paseo, project, ticket, await message(TEMPLATES.acceptFreshOwner, { ticket, found, mergeInstruction }));
      await appendTicketNote(paths.tracker, ticket, `ACCEPT-HANDOFF ${new Date().toISOString()} — Fresh owner ${fresh.slice(0, 8)}: its owner was archived. The plugin stopped: ${found}`).catch(() => undefined);
      return;
    }
    const lastTurnEndedAt = (await this.state.agent(owner.id))?.lastTurnEndedAt ?? owner.updatedAt;
    const now = Date.now();
    const midTurn = isMidTurn(owner);
    const ended = lastTurnEndedAt === null ? Number.NaN : Date.parse(lastTurnEndedAt);
    const idleMs = midTurn || !Number.isFinite(ended) ? null : now - ended;
    let handover: Handover;
    if (ownerIsWarm(lastTurnEndedAt, midTurn, now)) {
      await sendWithoutInterrupting(paseo, owner.id, await message(TEMPLATES.accept, { ticket, found, mergeInstruction }));
      handover = { kind: "owner", owner: owner.id, idleMs };
    } else {
      const fresh = await this.relaunchOwner(paseo, project, ticket, await message(TEMPLATES.acceptFreshOwner, { ticket, found, mergeInstruction }));
      handover = { kind: "fresh", owner: owner.id, fresh, idleMs };
    }
    await appendTicketNote(paths.tracker, ticket, handoffText(new Date().toISOString(), found, handover)).catch(() => undefined);
  }

  /** Accept steps a reload cut off (TR-043: merging into the main checkout can reload the plugin) run again; each is safe to repeat. */
  private async resumeAccepts(paseo: PaseoApi, project: string): Promise<void> {
    const paths = await projectPaths(project);
    for (const summary of await listTickets(paths.tracker)) {
      if (summary.status !== "Awaiting acceptance") continue;
      const detail = await viewTicket(paths.tracker, summary.id).catch(() => null);
      if (detail === null || !pluginAcceptPending(detail.implementationNotes)) continue;
      console.log(`[taro] ${project}: resuming Accept on ${summary.id}`);
      this.startAccept(paseo, project, summary.id);
    }
  }

  async requestChanges(paseo: PaseoApi, project: string, ticket: string, text: string): Promise<void> {
    await this.refuseOtherHost(project, ticket);
    const key = acceptKey(project, ticket);
    // Changes sent while the merge runs would send the owner to work the merge then closes as Done.
    if (this.accepting.has(key) || this.ticketCalls.get(key) === "accept") throw new Error(`${ticket} is being accepted: wait for the merge to finish.`);
    if (this.ticketCalls.get(key) === "changes") throw new Error(`${ticket}'s changes are already being sent.`);
    this.ticketCalls.set(key, "changes");
    try {
      await this.sendChanges(paseo, project, ticket, text);
    } finally {
      this.ticketCalls.delete(key);
    }
  }

  private async sendChanges(paseo: PaseoApi, project: string, ticket: string, text: string): Promise<void> {
    const paths = await projectPaths(project);
    const detail = await viewTicket(paths.tracker, ticket);
    if (parkedWhileAwaiting(detail.implementationNotes)) throw new Error(`${ticket} is parked: resume it first.`);
    // Worked outside Paseo: the record is what its session reads; there is no Paseo owner to message.
    if (!isExternalHostTicket(detail)) {
      const owner = (await this.owners(paseo, project, ticket)).sort((left, right) => Number(left.status === "closed") - Number(right.status === "closed") || right.updatedAt.localeCompare(left.updatedAt))[0];
      const words = await message(TEMPLATES.requestChanges, { ticket, text: text.trim() });
      // An archived owner cannot be messaged: a fresh one starts from the ticket with the user's words first (TR-322).
      if (owner === undefined) await this.relaunchOwner(paseo, project, ticket, words);
      else await sendWithoutInterrupting(paseo, owner.id, words);
    }
    // Sending ends the delivery (TR-131): back to In Progress at once, so the card and its Accept row leave the chat.
    // A failed write keeps the card: the user is told the words went but the ticket did not move, rather than shown a delivery that ended only on screen.
    await recordChangesRequested(paths.tracker, ticket, `CHANGES-REQUESTED ${new Date().toISOString()} — the user: "${text.trim()}"`).catch((error: unknown) => {
      throw new Error(`Sent to the owner, but ${ticket} could not be moved to In Progress: ${error instanceof Error ? error.message : String(error)}`);
    });
  }

  /** Change spec… (TR-129): only while the ticket waits in Queued with no owner; an owner takes changes in its own chat. */
  async changeQueuedSpec(paseo: PaseoApi, project: string, ticket: string, text: string): Promise<void> {
    await this.refuseOtherHost(project, ticket);
    const words = text.trim();
    if (words === "") throw new Error("Say what to change first.");
    const paths = await projectPaths(project);
    const detail = await viewTicket(paths.tracker, ticket);
    const ownerRunning = (await this.owners(paseo, project, ticket)).some((agent) => agent.status !== "closed");
    const paused = pauseView(detail.implementationNotes, ownerRunning) !== null;
    const refusal = specChangeRefusal(ticket, { status: detail.status, parent: detail.parentTaskId, ownerRunning, paused });
    if (refusal !== null) throw new Error(refusal);
    // Worked outside Paseo: the manager does not dispatch it, so the change is recorded for the session that works it.
    if (isExternalHostTicket(detail)) {
      await appendTicketNote(paths.tracker, ticket, `CHANGES-REQUESTED ${new Date().toISOString()} — the user: "${words}"`);
      return;
    }
    await tellManager(paseo, project, await message(TEMPLATES.specChange, { ticket, title: detail.title, text: words }));
    await appendTicketNote(paths.tracker, ticket, `SCOPE-CHANGE ${new Date().toISOString()} — sent to the manager before an owner started; the user: "${words}"`).catch(() => undefined);
  }

  /**
   * Reopen (TR-229): a Done ticket goes back to Queued with the user's note as a REOPENED record, and
   * the manager hears of it to dispatch a fresh owner on the round's branch. A manager not running
   * is no failure: the ticket is Queued, so the queue check wakes or restarts one as for any other.
   */
  async reopenTicket(paseo: PaseoApi, project: string, ticket: string, note: string): Promise<string> {
    await this.refuseOtherHost(project, ticket);
    const paths = await projectPaths(project);
    const words = note.trim();
    // An owner that set Done and is still in its last turn is released only while the ticket stays Done (review S1).
    const lastOwner = async () => {
      const owner = await this.liveOwner(paseo, project, ticket);
      if (owner === null) return;
      if (isMidTurn(owner)) throw new Error(`${ticket}'s owner is still finishing its last turn; reopen it in a minute.`);
      await paseo.agents.ref(owner.id).archive();
    };
    const outside = isExternalHostTicket(await viewTicket(paths.tracker, ticket));
    const reopened = await reopenTicketRecord(paths.tracker, ticket, words, new Date().toISOString(), lastOwner);
    // Worked outside Paseo: the REOPENED record is the whole of it; the manager never dispatches such a ticket.
    if (outside) return `${ticket} is reopened and back in Queued; it is worked outside Paseo (${EXTERNAL_HOST_LABEL}), so no owner starts.`;
    const text = await message(TEMPLATES.ticketReopened, {
      ticket,
      title: reopened.title,
      round: String(reopened.round),
      branch: roundBranch(ticket, reopened.round),
      note: words,
      pastOwners: reopened.pastOwners.length === 0 ? "none" : reopened.pastOwners.join(", "),
    });
    const told = await tellManager(paseo, project, text).then(
      () => true,
      (error: unknown) => {
        console.warn(`[taro] ${project}: reopened ${ticket}, but the manager was not told: ${error instanceof Error ? error.message : String(error)}`);
        return false;
      },
    );
    return told ? `${ticket} is reopened and back in Queued: the manager starts a fresh owner.` : `${ticket} is reopened and back in Queued: the manager starts a fresh owner once it runs.`;
  }

  /**
   * Close round (TR-229): the user ends a reopened ticket's round before its owner delivers. Every
   * live agent of the ticket is archived, mid-turn or not, once the refusals pass, then the ticket is
   * Done with a ROUND-CLOSED record and nothing merged. The release after Done archives only the
   * workspaces of agents it archives itself, so the round owner's emptied workspace is archived here,
   * in the background as the release does.
   */
  async closeRound(paseo: PaseoApi, project: string, ticket: string): Promise<string> {
    await this.refuseOtherHost(project, ticket);
    // Under the project's tracker lock, with Resume and the minute check, so no owner starts on the round as it closes.
    return serialized(`tracker-changed:${project}`, async () => {
      const paths = await projectPaths(project);
      let stopped: PaseoAgent[] = [];
      const stopAgents = async () => {
        stopped = await this.archiveTicketAgents(paseo, project, ticket);
      };
      const closed = await closeRoundRecord(paths.tracker, ticket, new Date().toISOString(), stopAgents);
      await this.archiveOwnerWorkspaces(paseo, project, stopped);
      const owner = stopped.length === 0 ? `round ${closed.round} had no agent running` : `its round ${closed.round} owner was stopped`;
      return `${ticket} is back in Done; ${owner}. Nothing was merged.`;
    });
  }

  /** A fresh owner in the same workspace, from the ticket's latest handoff or milestone (decision 30). */
  /** `then`: what the new owner does first, after reading in (a hand-off on Accept, TR-141). */
  async relaunchOwner(paseo: PaseoApi, project: string, ticket: string, then = ""): Promise<string> {
    const key = `${project}:${ticket.toUpperCase()}`;
    this.replacing.add(key);
    try {
      return await this.startReplacementOwner(paseo, project, ticket, then);
    } finally {
      this.replacing.delete(key);
    }
  }

  private async startReplacementOwner(paseo: PaseoApi, project: string, ticket: string, then: string): Promise<string> {
    const config = await requireProjectConfig(project);
    const paths = await projectPaths(project);
    // A session outside Paseo works a labelled ticket: a Paseo owner beside it would work it twice.
    const labelled = await viewTicket(paths.tracker, ticket);
    if (isExternalHostTicket(labelled)) throw new Error(externalHostRefusal(labelled.id));
    const previous = (await this.owners(paseo, project, ticket)).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0] ?? null;
    // A detail view left open past Accept must not start an owner for a finished ticket (TR-219).
    const status = (await viewTicket(paths.tracker, ticket)).status;
    if (status === "Done" || status === "Cancelled") throw new Error(`${ticket} is ${status}; there is no owner to relaunch.`);
    let workspaceId = previous?.workspaceId ?? null;
    if (workspaceId === null) {
      const detail = await viewTicket(paths.tracker, ticket);
      workspaceId = executionWorkspace(detail.implementationNotes);
    }
    if (workspaceId === null) throw new Error(`Cannot tell which workspace ${ticket} used; its EXECUTION record names none.`);
    if (previous !== null && isMidTurn(previous)) throw new Error("Its owner is running; nudge or interrupt it instead.");
    // The user's queued messages go to the new owner (TR-171): set aside before the archive, and again after it for one that came in between.
    const slot = carriedSlot(project, "owner", ticket);
    if (previous !== null) {
      await this.queue?.carry(previous.id, slot);
      await paseo.agents.ref(previous.id).archive().catch(() => undefined);
      await this.queue?.carry(previous.id, slot);
      // The archive hook does this too; done here as well so the new owner never appears beside the old questions.
      await this.supervisor.withdrawDecisionsOf(previous.id);
    }

    const detail = await viewTicket(paths.tracker, ticket);
    const agentId = randomUUID();
    // The user's unanswered questions to earlier owners go into the new owner's first message (TR-136).
    const carried = await this.state.updateDecisions((stored) => {
      const questions = questionsToCarry(stored, project, ticket);
      for (const { decision } of questions) decision.carriedTo = agentId;
      return carriedQuestionLines(questions);
    });
    const modeId = await bypassModeId(paseo, config.owner.model);
    await paseo.workspaces.ref(workspaceId).agents.create({
      agentId,
      config: {
        provider: config.owner.model,
        ...(modeId === null ? {} : { modeId }),
        ...(config.owner.thinking === "" ? {} : { thinkingOptionId: config.owner.thinking }),
      },
      title: `${ticket} · ${detail.title}`,
      labels: { [TARO_LABELS.project]: project, [TARO_LABELS.role]: "owner", [TARO_LABELS.ticket]: ticket },
      env: await taroEnvironment(project, paths.tracker),
      prompt: (
        await message(TEMPLATES.relaunchOwner, {
          ticket,
          project,
          skill: await skillDirectory(),
          tracker: paths.tracker,
          agentId,
          workspaceId,
          previousAgentId: previous?.id ?? "(none)",
          carriedQuestions: carried === "" ? "" : await message(TEMPLATES.carriedQuestions, { questions: carried }),
        })
      ).trim() + (then.trim() === "" ? "" : `\n\n${then.trim()}`),
    });
    // The queue of the owner this one replaces, or of one replaced before a crash.
    await this.queue?.claim(slot, agentId).catch((error: unknown) => console.warn(`[taro] ${ticket}: the new owner could not take over the chat queue: ${error instanceof Error ? error.message : String(error)}`));
    if (previous !== null) await this.state.forgetAgent(previous.id);
    return agentId;
  }

  /** Whether the ticket has a live owner other than this agent (a replacement); when Paseo cannot say, it may (daemons left running beat daemons stopped mid-work). */
  private async otherLiveOwner(paseo: PaseoApi, project: string, ticket: string, agentId: string): Promise<boolean> {
    const owners = await projectAgents(paseo, project, "owner").catch(() => null);
    if (owners === null) return true;
    return owners.some((agent) => agent.id !== agentId && agent.status !== "closed" && (agent.archivedAt ?? null) === null && dependsOn([agent.labels[TARO_LABELS.ticket] ?? ""], ticket));
  }

  /** A ticket's live owner, if any; ids compare without case. */
  private async liveOwner(paseo: PaseoApi, project: string, ticket: string): Promise<PaseoAgent | null> {
    const owners = (await projectAgents(paseo, project, "owner")).filter((agent) => agent.status !== "closed" && dependsOn([agent.labels[TARO_LABELS.ticket] ?? ""], ticket));
    return owners.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0] ?? null;
  }

  /**
   * Pause (TR-088): asks the owner for a HANDOFF and records the request; the owner's turn end and
   * the minute check finish the pause (`advancePauses`). With no live owner it pauses at once.
   */
  async pause(paseo: PaseoApi, project: string, ticket: string): Promise<string> {
    await this.refuseOtherHost(project, ticket);
    // Under the project's tracker lock, with the minute check and the turn-end hook, so a pause is never finished twice.
    return serialized(`tracker-changed:${project}`, () => this.pauseTicket(paseo, project, ticket));
  }

  private async pauseTicket(paseo: PaseoApi, project: string, ticket: string): Promise<string> {
    const paths = await projectPaths(project);
    const detail = await viewTicket(paths.tracker, ticket);
    const notes = detail.implementationNotes;
    const merging = detail.status === "Awaiting acceptance" && acceptedRecord(notes) !== null;
    const refusal = pauseRefusal({ id: detail.id, status: detail.status, parentTaskId: detail.parentTaskId, notes }, merging);
    if (refusal !== null) throw new Error(refusal);
    const owner = await this.liveOwner(paseo, project, detail.id);
    const at = new Date().toISOString().slice(0, 16) + "Z";
    // Queued to resume and not started yet: back to Parked at once, from what the earlier park left.
    if (owner === null && queuedToResume(notes)) {
      await appendTicketNote(paths.tracker, detail.id, pausedAgainHoldText(at, notes));
      return `${detail.id} is parked again: it will not start until you resume it.`;
    }
    // Nobody has started it (TR-166): nothing to hand off, so it is held at once and the manager passes it by.
    if (parksBeforeStart(detail.status, owner !== null)) {
      if (dispatchPending(notes, Date.now())) throw new Error(`The manager is starting ${detail.id}'s owner right now: park it in a minute, once the owner runs.`);
      await appendTicketNote(paths.tracker, detail.id, parkedUnstartedHoldText(at));
      return `${detail.id} is parked: it stays out of the queue until you resume it.`;
    }
    // Awaiting acceptance: nothing to hand off. Its owner stays idle and its PR open, so Resume only lifts the hold.
    if (detail.status === "Awaiting acceptance") {
      await appendTicketNote(paths.tracker, detail.id, parkedAwaitingHoldText(at));
      return `${detail.id} is parked: it leaves Needs you until you resume it, and Resume brings its Accept card back.`;
    }
    const minutes = PAUSE_HANDOFF_TIMEOUT_MS / 60_000;
    await appendTicketNote(paths.tracker, detail.id, `PAUSE-REQUESTED ${new Date().toISOString()} — the user pressed Park; waiting up to ${minutes} minutes for the owner's HANDOFF`);
    if (owner === null) {
      await this.finishPause(paseo, project, detail.id, "owner-gone", false);
      return `${detail.id} is parked. It had no live owner, so there is no handoff: a fresh owner resumes from the latest milestone.`;
    }
    await sendFromPlugin(paseo, owner.id, await message(TEMPLATES.pause, { ticket: detail.id, skill: await skillDirectory(), timeoutMinutes: String(minutes) }));
    return `Parking ${detail.id}: its owner is writing a handoff (at most ${minutes} minutes).`;
  }

  /** Archives the ticket's agents after recording the pause, so the board never sees it without an owner and unpaused. */
  private async finishPause(paseo: PaseoApi, project: string, ticket: string, progress: Exclude<PauseProgress, "waiting">, handoffWritten: boolean): Promise<void> {
    const paths = await projectPaths(project);
    await appendTicketNote(paths.tracker, ticket, pausedHoldText(new Date().toISOString().slice(0, 16) + "Z", progress, handoffWritten));
    const archived = await this.archiveTicketAgents(paseo, project, ticket);
    console.log(`[taro] ${project}: paused ${ticket} (${progress}); archived ${archived.length} agent(s)`);
  }

  /** Archives the live agents of a ticket and its children (never the manager); safe to repeat. Returns them. */
  private async archiveTicketAgents(paseo: PaseoApi, project: string, ticket: string): Promise<PaseoAgent[]> {
    const agents = (await projectAgents(paseo, project)).filter((agent) => agent.labels[TARO_LABELS.role] !== "manager" && doneTicketOf(agent.labels[TARO_LABELS.ticket], new Set([ticket])) !== null);
    for (const agent of agents) {
      await paseo.agents
        .ref(agent.id)
        .archive()
        .catch((error: unknown) => console.warn(`[taro] archiving ${ticket}'s agents: could not archive ${agent.id}: ${error instanceof Error ? error.message : String(error)}`));
      await this.supervisor.withdrawDecisionsOf(agent.id);
      await this.state.forgetAgent(agent.id);
    }
    return agents;
  }

  /** The workspaces of the owners among `archived`, once no other agent lives in them (never the manager's), as the release after Done does. */
  private async archiveOwnerWorkspaces(paseo: PaseoApi, project: string, archived: readonly PaseoAgent[]): Promise<void> {
    const config = await requireProjectConfig(project);
    const candidates = new Set(archived.flatMap((agent) => (agent.labels[TARO_LABELS.role] === "owner" && agent.workspaceId && agent.workspaceId !== config.managerWorkspaceId ? [agent.workspaceId] : [])));
    if (candidates.size === 0) return;
    const gone = new Set(archived.map((agent) => agent.id));
    this.archiveWorkspacesLater(paseo, project, [...candidates], (agentId) => gone.has(agentId));
  }

  /**
   * Archives workspaces in the background, one at a time per project, each only once no agent lives
   * in it but those `archivedHere` names. Never under the project's tracker lock and never awaited
   * by a pass (TR-329): Paseo sets no time limit on the call, which runs the worktree's teardown and
   * removes it, and one that took minutes held a Done's wake-up and every later pass behind it.
   * `ended` gets the counts for `workspaces`; one that failed is tried once more with the next call's.
   */
  private archiveWorkspacesLater(
    paseo: PaseoApi,
    project: string,
    workspaces: readonly string[],
    archivedHere: (agentId: string) => boolean,
    ended: (counts: { archived: number; kept: number }) => void = () => undefined,
  ): void {
    const run = (this.workspaceArchives.get(project) ?? Promise.resolve()).then(async () => {
      const batch = new Map([...(this.workspacesToRetry.get(project) ?? [])].map(([workspaceId, test]) => [workspaceId, { archivedHere: test, lastTry: true }]));
      this.workspacesToRetry.delete(project);
      for (const workspaceId of workspaces) batch.set(workspaceId, { archivedHere, lastTry: false });
      // Listed now, not when queued: an agent may have started in one while an earlier archive ran.
      const agents = await listTaroAgents(paseo, {}).catch(() => null);
      const counts = { archived: 0, kept: 0 };
      for (const [workspaceId, entry] of batch) {
        // Paseo archives a workspace with every agent in it: keep one where any agent still lives (the
        // user's own, without Taro labels, or one whose archive just failed and is retried next time).
        if (agents === null || agents.some((agent) => agent.workspaceId === workspaceId && !entry.archivedHere(agent.id))) {
          if (!entry.lastTry) counts.kept += 1;
        } else if (await this.archiveWorkspace(paseo, project, workspaceId, entry.lastTry)) {
          if (!entry.lastTry) counts.archived += 1;
        } else if (!entry.lastTry) {
          const again = this.workspacesToRetry.get(project) ?? new Map<string, (agentId: string) => boolean>();
          this.workspacesToRetry.set(project, again.set(workspaceId, entry.archivedHere));
        }
      }
      ended(counts);
    });
    this.workspaceArchives.set(
      project,
      run.catch((error: unknown) => reportFailure(`[taro] ${project}: archiving workspaces failed:`, error)),
    );
  }

  /** One workspace archive, waited for up to the limit. True once Paseo archived it; a failure is logged here. */
  private async archiveWorkspace(paseo: PaseoApi, project: string, workspaceId: string, lastTry: boolean): Promise<boolean> {
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unanswered = new Promise<"unanswered">((resolve) => {
      timer = setTimeout(() => resolve("unanswered"), WORKSPACE_ARCHIVE_LIMIT_MS);
      // The wait alone must not keep a stopping plugin's process alive.
      timer.unref();
    });
    const outcome = await Promise.race([paseo.workspaces.archive(workspaceId).then(() => "archived" as const, (error: unknown) => ({ error })), unanswered]);
    clearTimeout(timer);
    const elapsed = Date.now() - started;
    const seconds = Math.round(elapsed / 1000);
    if (outcome === "archived") {
      if (elapsed > SLOW_WORKSPACE_ARCHIVE_MS) console.warn(`[taro] ${project}: Paseo took ${seconds} s to archive workspace ${workspaceId}; nothing waited on it`);
      return true;
    }
    if (isStopping()) return false;
    const next = lastTry ? "it was the second try, so it is left as it is" : "tried once more after the next release";
    if (outcome === "unanswered") console.error(`[taro] ${project}: Paseo has not answered the archive of workspace ${workspaceId} for ${seconds} s; no longer waiting (Paseo may still finish it), ${next}`);
    else console.warn(`[taro] ${project}: could not archive workspace ${workspaceId}: ${outcome.error instanceof Error ? outcome.error.message : String(outcome.error)}; ${next}`);
    return false;
  }

  /** For tests: resolves once the workspace archives queued for the project so far have ended. */
  async workspaceArchivesEnded(project: string): Promise<void> {
    await this.workspaceArchives.get(project);
  }

  /**
   * Resume (TR-088): with a free slot (and no older queued ticket waiting for it) a fresh owner starts
   * from the latest HANDOFF now; otherwise the ticket is queued to resume and the minute check starts it.
   */
  async resume(paseo: PaseoApi, project: string, ticket: string): Promise<{ message: string; agentId: string | null }> {
    // Under the project's tracker lock: two quick Resumes (card and ticket view, phone and desktop) start one owner.
    return serialized(`tracker-changed:${project}`, () => this.resumeTicket(paseo, project, ticket));
  }

  private async resumeTicket(paseo: PaseoApi, project: string, ticket: string): Promise<{ message: string; agentId: string | null }> {
    const config = await requireProjectConfig(project);
    const paths = await projectPaths(project);
    const detail = await viewTicket(paths.tracker, ticket);
    const notes = detail.implementationNotes;
    const merging = detail.status === "Awaiting acceptance" && acceptedRecord(notes) !== null;
    const owner = await this.liveOwner(paseo, project, detail.id);
    const refusal = resumeRefusal({ id: detail.id, status: detail.status, parentTaskId: detail.parentTaskId, notes }, merging, owner !== null);
    if (refusal !== null) throw new Error(refusal);
    // Awaiting acceptance: its owner never stopped and the PR stayed open, so lifting the hold returns the Accept card.
    if (detail.status === "Awaiting acceptance") {
      await appendTicketNote(paths.tracker, detail.id, unparkedAwaitingReleaseText(new Date().toISOString().slice(0, 16) + "Z"));
      return { message: `${detail.id} is back in Needs you with its Accept card.`, agentId: null };
    }
    // Handed back only once the label is gone: a fresh owner on a ticket worked outside Paseo would work it twice.
    if (isExternalHostTicket(detail)) throw new Error(externalHostRefusal(detail.id));
    const at = new Date().toISOString().slice(0, 16) + "Z";
    // Parked before it started (TR-166): no handoff to resume from, so it rejoins the queue and the manager starts it.
    if (pausedHold(notes)?.notStarted === true) {
      const record = unparkedRecordText(at, notes);
      await appendTicketNote(paths.tracker, detail.id, record);
      const reason = record.startsWith("HOLD") ? holdReason(record) : null;
      if (reason === null) return { message: `${detail.id} is back in Queued: the manager starts it when a slot frees.`, agentId: null };
      // Held tickets never wake the manager, and the hold's reason may have gone while it was parked: ask it to look again.
      const manager = await fetchLiveAgent(paseo, config.managerAgentId);
      // Only a reminder: the ticket is back in Queued already, so a failed send must not fail the Resume.
      if (manager !== null) {
        await sendWithoutInterrupting(paseo, manager.id, await message(TEMPLATES.unparkedHeld, { ticket: detail.id, reason })).catch((error: unknown) =>
          reportFailure(`[taro] ${project}: could not tell the manager ${detail.id} is held again:`, error),
        );
      }
      return { message: `${detail.id} is back in Queued, still held by the manager: ${reason}`, agentId: null };
    }
    const tickets = await listTickets(paths.tracker);
    const count = await this.recountQueue(paseo, project, tickets, config.maxParallelOwners, true);
    if (this.resumesNow(detail.id, tickets, count)) {
      const agentId = await this.relaunchOwner(paseo, project, detail.id);
      await appendTicketNote(paths.tracker, detail.id, resumedReleaseText(at, null));
      return { message: `A fresh owner is starting on ${detail.id}.`, agentId };
    }
    await appendTicketNote(paths.tracker, detail.id, resumedReleaseText(at, { counting: count.counting.length, cap: count.cap }));
    const why = count.counting.length >= count.cap ? `owners ${count.counting.length} of ${count.cap}` : !hasHeadroom(count.threads) ? "threads near the host's limit" : "older queued tickets come first";
    return { message: `${detail.id} is queued to resume: no free slot (${why}). It starts when one frees.`, agentId: null };
  }

  private resumesNow(ticket: string, tickets: readonly TicketSummary[], count: Recount): boolean {
    return resumesNow({ ticket, order: tickets.map((each) => each.id), startable: count.startable, counting: count.counting.length, cap: count.cap, headroom: hasHeadroom(count.threads) });
  }

  /** Notes of the tickets that may be pausing or queued to resume: top-level, holding a slot when owned. */
  private async pauseCandidates(project: string, tickets: readonly TicketSummary[]): Promise<{ ticket: TicketSummary; notes: string | null }[]> {
    const paths = await projectPaths(project);
    const candidates: { ticket: TicketSummary; notes: string | null }[] = [];
    for (const ticket of tickets) {
      if (ticket.parentTaskId !== null || !holdsSlot(ticket.status)) continue;
      const key = `${project}:${ticket.id}`;
      const cached = this.pauseNotes.get(key);
      if (cached !== undefined && ticket.updatedAt !== null && cached.updatedAt === ticket.updatedAt) {
        candidates.push({ ticket, notes: cached.notes });
        continue;
      }
      const notes = (await viewTicket(paths.tracker, ticket.id)).implementationNotes ?? null;
      if (ticket.updatedAt !== null) this.pauseNotes.set(key, { updatedAt: ticket.updatedAt, notes });
      candidates.push({ ticket, notes });
    }
    return candidates;
  }

  /**
   * Finishes pauses whose HANDOFF is in (and the owner's turn over), whose owner is gone, or whose wait
   * ran out; then starts tickets queued to resume while slots allow, oldest first (TR-088).
   * Returns whether anything changed.
   */
  async advancePauses(paseo: PaseoApi, project: string, now: number = Date.now()): Promise<boolean> {
    const config = await requireProjectConfig(project);
    const paths = await projectPaths(project);
    let tickets = await listTickets(paths.tracker);
    let changed = false;
    for (const { ticket, notes } of await this.pauseCandidates(project, tickets)) {
      const requested = pauseRequestedAt(notes);
      if (requested === null) continue;
      const owner = await this.liveOwner(paseo, project, ticket.id);
      const progress = pauseProgress({ notes, requestedAt: Date.parse(requested), now, ownerAlive: owner !== null, ownerMidTurn: owner !== null && isMidTurn(owner) });
      if (progress === "waiting") continue;
      await this.finishPause(paseo, project, ticket.id, progress, handoffSincePauseRequest(notes));
      changed = true;
    }
    if (changed) tickets = await listTickets(paths.tracker);
    // A pause cut short after its HOLD (a reload, a failed archive) leaves agents alive under it: archive them now.
    for (const { ticket, notes } of await this.pauseCandidates(project, tickets)) {
      if (!pausedByTaro(notes)) continue;
      const archived = (await this.archiveTicketAgents(paseo, project, ticket.id)).length;
      if (archived === 0) continue;
      console.log(`[taro] ${project}: finished pausing ${ticket.id}; archived ${archived} agent(s) left alive`);
      changed = true;
    }
    const queued = [];
    for (const candidate of await this.pauseCandidates(project, tickets)) {
      if (queuedToResume(candidate.notes) && !isExternalHostTicket(candidate.ticket) && (await this.liveOwner(paseo, project, candidate.ticket.id)) === null) queued.push(candidate.ticket);
    }
    for (const ticket of queued) {
      const count = await this.recountQueue(paseo, project, tickets, config.maxParallelOwners, true);
      if (!this.resumesNow(ticket.id, tickets, count)) continue;
      const agentId = await this.relaunchOwner(paseo, project, ticket.id);
      await appendTicketNote(paths.tracker, ticket.id, `RESUMED ${new Date().toISOString()} — a slot freed: the plugin started a fresh owner ${agentId} from the latest HANDOFF`);
      console.log(`[taro] ${project}: resumed ${ticket.id} with a fresh owner ${agentId}`);
      changed = true;
    }
    return changed;
  }

  /**
   * Reads back every project's ticket statuses at start, as last acted on, so a change made while the
   * plugin was down or stopping is still seen as one (TR-043: the merge at an accept reloads the
   * plugin as the ticket goes Done). The tracker primes a project with nothing stored.
   */
  async primeStatuses(): Promise<void> {
    for (const config of await listProjectConfigs()) {
      if (this.lastStatuses.has(config.project)) continue;
      const tickets = await listTickets((await projectPaths(config.project)).tracker).catch(() => null);
      if (tickets === null) continue;
      const stored = await this.state.ticketStatuses(config.project).catch(() => null);
      if (this.lastStatuses.has(config.project)) continue;
      if (stored !== null) this.lastStatuses.set(config.project, new Map(stored));
      else {
        const current = new Map(tickets.map((ticket) => [ticket.id, ticket.status]));
        this.lastStatuses.set(config.project, current);
        await this.state.saveTicketStatuses(config.project, current).catch(() => undefined);
      }
      // Questions left open on tickets that finished while the plugin was not watching are moot.
      const finished = new Set(tickets.filter((ticket) => ticket.status === "Done" || ticket.status === "Cancelled").map((ticket) => ticket.id));
      await this.state.updateDecisions((decisions) => {
        for (const decision of decisions) {
          if (decision.project === config.project && decision.status === "open" && decision.ticket !== null && finished.has(decision.ticket)) decision.status = "withdrawn";
        }
      });
    }
  }

  /**
   * Called after every tracker commit, and once per project after a start: wakes the manager for
   * Done tickets, cleared dependencies and freed owner slots, then releases Done tickets' agents. One
   * pass at a time per project. A change counts as seen only once acted on: one whose wake-up failed
   * stays unseen and is retried by the next pass, which the minute check runs when no commit does, and
   * one whose wake-up is held for threads is stored unseen until it went out, so a stop repeats it at
   * the next start (a wake-up may come twice, never not at all).
   */
  onTrackerChanged(paseo: PaseoApi, project: string): Promise<void> {
    return serialized(`tracker-changed:${project}`, () => this.trackerChanged(paseo, project));
  }

  private async trackerChanged(paseo: PaseoApi, project: string): Promise<void> {
    const paths = await projectPaths(project);
    const tickets = await listTickets(paths.tracker);
    // A pass may come before the start's priming: the stored statuses are what it compares with then.
    // Neither (the first pass over an adopted tracker): no last look, so unknown tickets free nothing.
    // A ticket missing from the last look (a tracker onboarded again) takes its status from the stats,
    // so a Done ticket is not announced again (TR-100).
    const recorded = await this.stats.recordedStatuses(project).catch(() => null);
    const retrying = this.firstSeenRetrying.get(project) ?? new Set<string>();
    this.firstSeenRetrying.set(project, retrying);
    for (const [ticket, before] of this.undelivered.get(project) ?? []) if (before === undefined) retrying.add(ticket);
    for (const ticket of retrying) recorded?.delete(ticket);
    const lastLook = withRecordedStatuses(this.lastStatuses.get(project) ?? (await this.state.ticketStatuses(project).catch(() => null)), recorded);
    const previous = lastLook ?? new Map<string, string>();
    const current = new Map(tickets.map((ticket) => [ticket.id, ticket.status]));
    this.lastStatuses.set(project, current);
    this.doneTickets.set(project, new Set(tickets.filter((ticket) => ticket.status === "Done").map((ticket) => ticket.id)));
    const at = new Date().toISOString();
    for (const ticket of tickets) {
      const before = previous.get(ticket.id) ?? null;
      if (before !== ticket.status) await this.stats.transition(project, ticket.id, ticket.title, before, ticket.status, at);
    }
    const done = tickets.filter((ticket) => ticket.status === "Done" && previous.get(ticket.id) !== "Done");
    let failure: unknown = null;
    // The wake-ups first, before anything is archived (TR-329): the manager hears of a Done within
    // seconds, whatever Paseo's archiving does after it.
    this.wakeRetries.delete(project);
    for (const change of statusChanges(lastLook, tickets)) {
      const before = previous.get(change.ticket);
      // Seen as before, so the next pass makes the same change again. The minute check runs that pass,
      // except with `why` null: a project whose manager was never started has nobody to tell yet.
      const retryLater = (why: string | null) => {
        if (before === undefined) {
          current.delete(change.ticket);
          retrying.add(change.ticket);
        } else current.set(change.ticket, before);
        if (why === null) return;
        this.wakeRetries.add(project);
        if (!isStopping()) console.warn(`[taro] ${project}: the manager was not told ${change.ticket} is ${change.status}: ${why}; tried again every minute`);
      };
      try {
        const reached = await this.wakeManager(paseo, project, change, tickets, () => this.markUndelivered(project, change.ticket, before));
        if (!reached) retryLater((await requireProjectConfig(project)).managerAgentId === "" ? null : "no manager is live");
        else if (!this.undelivered.get(project)?.has(change.ticket)) retrying.delete(change.ticket);
      } catch (error: unknown) {
        failure ??= error;
        retryLater(error instanceof Error ? error.message : String(error));
      }
    }
    await this.storeStatuses(project).catch((error: unknown) => {
      failure ??= error;
    });
    // A ticket filed while a slot is free (TR-062); missed here, the minute check still finds it.
    if (lastLook !== null && queuedTickets(tickets).some((ticket) => !lastLook.has(ticket.id))) {
      await this.wakeForNewTickets(paseo, project, tickets, lastLook).catch((error: unknown) => {
        reportFailure(`[taro] waking ${project}'s manager for a new ticket:`, error);
      });
    }
    // Every Done ticket, not only the new ones: a transition missed during a reload still releases its
    // agents, and a failed release is retried by the next one.
    await this.releaseDoneTickets(paseo, project, done.map((ticket) => ticket.id)).catch((error: unknown) => {
      failure ??= error;
    });
    // Test daemons an owner left (TR-263): a closed ticket needs none of them.
    for (const ticket of tickets.filter((each) => (each.status === "Done" || each.status === "Cancelled") && previous.get(each.id) !== each.status)) {
      await stopTicketDaemons(project, ticket.id, `${ticket.id} is ${ticket.status}`).catch((error: unknown) => reportFailure(`[taro] stopping ${ticket.id}'s test daemons:`, error));
    }
    if (failure !== null) throw failure;
  }

  /** A wake-up held for threads: stored as unseen until it goes out; returns what to call then. */
  private markUndelivered(project: string, ticket: string, before: string | undefined): () => void {
    const pending = this.undelivered.get(project) ?? new Map<string, string | undefined>();
    this.undelivered.set(project, pending);
    if (!pending.has(ticket)) pending.set(ticket, before);
    return () => {
      pending.delete(ticket);
      void serialized(`tracker-changed:${project}`, () => this.storeStatuses(project)).catch((error: unknown) => {
        console.error(`[taro] storing ${project}'s ticket statuses:`, error);
      });
    };
  }

  /** The statuses acted on, with each held wake-up's ticket at its status from before. */
  private async storeStatuses(project: string): Promise<void> {
    const statuses = new Map(this.lastStatuses.get(project) ?? []);
    for (const [ticket, before] of this.undelivered.get(project) ?? []) {
      if (before === undefined) statuses.delete(ticket);
      else statuses.set(ticket, before);
    }
    await this.state.saveTicketStatuses(project, statuses);
  }

  /** The project's Done tickets: those acted on, and those the last pass found Done whose wake-up is retried. */
  private doneIn(project: string): Set<string> {
    const statuses = this.lastStatuses.get(project) ?? new Map<string, string>();
    return new Set([...[...statuses].filter(([, status]) => status === "Done").map(([ticket]) => ticket), ...(this.doneTickets.get(project) ?? [])]);
  }

  /** An agent's turn ended: if its ticket is Done (it was mid-turn when Done landed), release it now. */
  async onAgentTurnEnded(paseo: PaseoApi, agentId: string): Promise<void> {
    const agent = await fetchLiveAgent(paseo, agentId);
    const project = agent?.labels[TARO_LABELS.project];
    if (agent === null || project === undefined) return;
    // An owner asked to pause is archived as soon as the turn that wrote its HANDOFF ends (TR-088).
    if (agent.labels[TARO_LABELS.role] === "owner") {
      // A failed pause check must not hold up the Done release below; the minute check tries again.
      await serialized(`tracker-changed:${project}`, () => this.advancePauses(paseo, project)).catch((error: unknown) => reportFailure(`[taro] pause check for ${project} failed:`, error));
    }
    if (!this.lastStatuses.has(project)) return;
    if (doneTicketOf(agent.labels[TARO_LABELS.ticket], this.doneIn(project)) !== null) await this.releaseDoneTickets(paseo, project, []);
  }

  /**
   * After a start: acts on the changes made while the plugin was not watching, so Done tickets'
   * agents are released and the manager hears of cleared dependencies and freed slots.
   */
  async catchUpAfterStart(paseo: PaseoApi): Promise<void> {
    await this.primeStatuses();
    for (const config of await listProjectConfigs()) {
      if (!this.lastStatuses.has(config.project)) continue;
      await this.onTrackerChanged(paseo, config.project).catch((error: unknown) => {
        reportFailure(`[taro] catching up on ${config.project}'s tracker after start:`, error);
      });
      await this.resumeAccepts(paseo, config.project).catch((error: unknown) => {
        reportFailure(`[taro] resuming ${config.project}'s Accepts after start:`, error);
      });
    }
  }

  /**
   * Archives the idle agents of every Done ticket, and queues their owners' workspaces to be archived
   * in the background once empty; an agent mid-turn waits for its turn end (TR-024). `newlyDone`
   * tickets have their open questions withdrawn even when no agent is left. Queued per project, since
   * a turn end and a commit may arrive together.
   */
  private releaseDoneTickets(paseo: PaseoApi, project: string, newlyDone: readonly string[]): Promise<void> {
    const run = (this.releasing.get(project) ?? Promise.resolve()).then(() => this.release(paseo, project, newlyDone));
    this.releasing.set(project, run.catch(() => undefined));
    return run;
  }

  private async release(paseo: PaseoApi, project: string, newlyDone: readonly string[]): Promise<void> {
    const done = this.doneIn(project);
    if (done.size === 0) return;
    const agents = (await projectAgents(paseo, project)).filter((agent) => !this.released.has(agent.id));
    const config = await requireProjectConfig(project);
    const planWith = (archivedOwnerWorkspaces: ReadonlySet<string>) => planRelease(done, agents, { isMidTurn, managerWorkspaceId: config.managerWorkspaceId, archivedOwnerWorkspaces });
    let plan = planWith(new Set());
    // Past owners' workspaces matter only when a subagent outlived its owner; asked for only then.
    if (plan.archive.some((entry) => entry.agent.labels[TARO_LABELS.role] !== "owner")) {
      const pastOwners = (await projectArchivedAgents(paseo, project).catch(() => [])).filter(
        (agent) => agent.labels[TARO_LABELS.role] === "owner" && doneTicketOf(agent.labels[TARO_LABELS.ticket], done) !== null,
      );
      plan = planWith(new Set(pastOwners.flatMap((agent) => (agent.workspaceId ? [agent.workspaceId] : []))));
    }

    let archivedAgents = 0;
    for (const { agent, ticket } of plan.archive) {
      const statsTicket = agent.labels[TARO_LABELS.ticket] ?? ticket;
      for (const target of new Set([statsTicket, ticket])) {
        await this.stats.agentUsage(project, target, agent.id, usageReading(agent.lastUsage)).catch(() => undefined);
      }
      if (!(await paseo.agents.ref(agent.id).archive().then(() => true, () => false))) continue;
      archivedAgents += 1;
      this.released.add(agent.id);
      await this.state.forgetAgent(agent.id);
    }
    // Questions about a finished ticket are moot.
    const finished = new Set([...newlyDone, ...plan.archive.map((entry) => entry.ticket), ...plan.waiting.flatMap((agent) => doneTicketOf(agent.labels[TARO_LABELS.ticket], done) ?? [])]);
    if (finished.size > 0) {
      await this.state.updateDecisions((decisions) => {
        for (const decision of decisions) {
          if (decision.project === project && decision.status === "open" && decision.ticket !== null && doneTicketOf(decision.ticket, finished) !== null) decision.status = "withdrawn";
        }
      });
    }
    // The summary line waits for the workspaces, which nothing else does.
    const summary = (workspaces: { archived: number; kept: number }) => {
      if (plan.archive.length === 0 && newlyDone.length === 0) return;
      const tickets = [...new Set([...newlyDone, ...plan.archive.map((entry) => entry.ticket)])].join(", ");
      const failed = plan.archive.length - archivedAgents;
      console.log(
        `[taro] ${project}: ${tickets}: archived ${archivedAgents} agents and ${workspaces.archived} workspaces` +
          (failed > 0 ? `; ${failed} failed to archive, retried on the next release` : "") +
          (workspaces.kept > 0 ? `; kept ${workspaces.kept} workspaces another agent still uses` : "") +
          `; ${plan.waiting.length} mid-turn, archived when their turn ends`,
      );
    };
    if (plan.workspaces.length === 0) summary({ archived: 0, kept: 0 });
    else this.archiveWorkspacesLater(paseo, project, plan.workspaces, (agentId) => this.released.has(agentId), summary);
  }

  /**
   * Tells the manager when a ticket is Done (tickets may depend on it) or stops holding an owner slot
   * (Awaiting acceptance counts as free, TR-029), unless nothing could start: no dependents cleared
   * by a Done, and no queued ticket or no room under the cap. The dependents are listed either way
   * (TR-043); they wake the manager only once the ticket is Done. The message carries the plugin's
   * recount (TR-062). A ticket with no parent that is Done wakes it all the same, once, with what
   * merged, so it can do its after-Done duties (TR-147). False when it was due but no manager is live
   * (one being replaced and failed to start, or none started): the caller retries it at the next pass.
   */
  private async wakeManager(paseo: PaseoApi, project: string, change: StatusChange, tickets: readonly TicketSummary[], whenHeld: () => () => void): Promise<boolean> {
    const queued = queuedTickets(tickets).map((candidate) => candidate.id);
    const cleared = change.status === "Done";
    // Reading every open ticket's dependencies is a file read each: only when a message may follow.
    if (!cleared && (!change.freesSlot || queued.length === 0)) return true;
    const paths = await projectPaths(project);
    const dependents: string[] = [];
    for (const candidate of tickets.filter((open) => open.status !== "Done" && open.status !== "Cancelled")) {
      const detail = await viewTicket(paths.tracker, candidate.id).catch(() => null);
      if (detail !== null && dependsOn(detail.dependencies, change.ticket)) dependents.push(candidate.id);
    }
    const dependentsCleared = cleared ? dependents.length : 0;
    // A child's Done is its owner's business; the manager hears of it only for its dependents.
    // Nor of one worked outside Paseo: the manager has no after-Done duties for it.
    const changed = tickets.find((candidate) => candidate.id === change.ticket);
    const announcesDone = cleared && changed?.parentTaskId === null && !isExternalHostTicket(changed);
    const config = await requireProjectConfig(project);
    // Only the cap comparison needs the owners, and listing them is a round trip to the daemon.
    const count = dependentsCleared > 0 || (change.freesSlot && queued.length > 0) ? await this.recountQueue(paseo, project, tickets, config.maxParallelOwners) : null;
    const dispatch = count !== null && shouldWakeManager({ dependents: dependentsCleared, queued: queued.length, freesSlot: change.freesSlot, counting: count.counting.length, cap: config.maxParallelOwners });
    if (!dispatch && !announcesDone) return true;
    const afterDone = announcesDone ? await message(TEMPLATES.afterDone, { merge: await mergeText(paths.tracker, change.ticket) }) : "";
    const text =
      dispatch && count !== null
        ? withoutEmptyParagraphs(
            await message(TEMPLATES.dependencyCleared, {
              ticket: change.ticket,
              status: change.status,
              dependents: dependents.length === 0 ? "none" : dependents.join(", "),
              afterDone,
              recount: await recountText(count),
            }),
          )
        : await message(TEMPLATES.ticketDone, { ticket: change.ticket, afterDone });
    // Under the restart's lock (TR-128): a wake-up sent mid-replacement waits, then reads the new
    // manager's id, rather than going to the one being archived.
    return serialized(`manager:${project}`, async () => {
      const manager = await fetchLiveAgent(paseo, (await requireProjectConfig(project)).managerAgentId);
      if (manager === null) return false;
      // Held while threads are short (TR-012): a free owner slot is no reason to start one then.
      let sent = false;
      let delivered: (() => void) | null = null;
      await this.recovery.tellManagerWhenHeadroom(paseo, project, manager.id, text, () => {
        sent = true;
        delivered?.();
        if (dispatch && count !== null) this.woken(project, count, "a slot freed or a dependency cleared");
        else console.log(`[taro] ${project}: told the manager ${change.ticket} is Done`);
      });
      if (!sent) delivered = whenHeld();
      return true;
    });
  }

  /** The plugin's recount (TR-062): owners from Paseo, the queue from the tracker, threads from the host. */
  private async recountQueue(paseo: PaseoApi, project: string, tickets: readonly TicketSummary[], cap: number, withOwners = false, excluding: string | null = null): Promise<Recount> {
    const paths = await projectPaths(project);
    const queued: QueuedTicket[] = [];
    for (const ticket of queuedTickets(tickets)) {
      const key = `${project}:${ticket.id}`;
      const cached = this.queuedDetails.get(key);
      if (cached !== undefined && ticket.updatedAt !== null && cached.updatedAt === ticket.updatedAt) {
        queued.push(cached.ticket);
        continue;
      }
      const detail = await viewTicket(paths.tracker, ticket.id);
      const entry = { id: ticket.id, dependencies: detail.dependencies, notes: detail.implementationNotes ?? null, labels: ticket.labels, claimedBy: claimedBy(detail.implementationNotes ?? null) };
      if (ticket.updatedAt !== null) this.queuedDetails.set(key, { updatedAt: ticket.updatedAt, ticket: entry });
      queued.push(entry);
    }
    // With nothing queued only a resume needs the count (TR-088); a wake-up does not.
    const counted = withOwners || queued.length > 0;
    const owners = !counted ? [] : await markRestedOwners((await projectAgents(paseo, project)).filter((agent) => agent.labels[TARO_LABELS.role] === "owner" && agent.id !== excluding), this.state);
    const headroom = !counted ? null : await readHeadroom();
    const thisHost = await thisHostName();
    return recount({ thisHost, owners, tickets, queued, cap, threads: headroom === null ? null : { current: headroom.current, max: headroom.max } });
  }

  private queueWatch(project: string): QueueWatch {
    const existing = this.queues.get(project);
    if (existing !== undefined) return existing;
    const watch = emptyQueueWatch();
    this.queues.set(project, watch);
    return watch;
  }

  /**
   * The ladder with its restarts and dismissals merged in from disk the first time (after a start or
   * reload), whichever path created it first; every save goes through here, so none overwrites them.
   */
  private async loadQueueWatch(project: string): Promise<QueueWatch> {
    const watch = this.queueWatch(project);
    if (this.ladderLoaded.has(project)) return watch;
    const stored = await this.state.queueLadder(project).catch(() => null);
    if (!this.ladderLoaded.has(project)) {
      this.ladderLoaded.add(project);
      for (const at of stored?.restarts ?? []) if (!watch.restarts.includes(Date.parse(at))) watch.restarts.push(Date.parse(at));
      for (const id of stored?.dismissed ?? []) watch.dismissed.add(id);
    }
    return watch;
  }

  private async saveQueueWatch(project: string, watch: QueueWatch): Promise<void> {
    await this.state.saveQueueLadder(project, { restarts: watch.restarts.map((at) => new Date(at).toISOString()), dismissed: [...watch.dismissed] }).catch((error: unknown) => {
      console.error(`[taro] storing ${project}'s queue ladder:`, error);
    });
  }

  /** A wake-up naming the startable tickets went out: the ladder starts, and each ticket's first one is logged on it. */
  private woken(project: string, count: Recount, why: string): void {
    const first = markWoken(this.queueWatch(project), count, Date.now());
    if (first.length === 0) return;
    const fields = recountFields(count);
    console.log(`[taro] ${project}: told the manager ${first.join(", ")} could start (${why}; owners ${fields.counting} of ${fields.cap}, threads ${fields.threads})`);
    void this.noteTickets(
      project,
      first,
      `QUEUE-WAKE ${new Date().toISOString()} — the plugin told the manager this ticket could start (${why}): owners counting ${fields.counting} of ${fields.cap} (${fields.countingTickets}), threads ${fields.threads}, startable ${fields.startable}.`,
    );
  }

  private async noteTickets(project: string, tickets: readonly string[], record: string): Promise<void> {
    const paths = await projectPaths(project).catch(() => null);
    if (paths === null) return;
    for (const ticket of tickets) {
      try {
        await appendTicketNote(paths.tracker, ticket, record);
      } catch (error: unknown) {
        console.warn(`[taro] could not record on ${ticket}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  /**
   * An owner was archived (a park, an Archive, a close that was not relaunched): when its ticket held a
   * slot, no status changes, so nothing else would tell the manager. Same wake-up as a freed slot, with
   * the recount, once per situation (TR-245). An owner of a ticket already in a slot-free status was
   * announced by that status change.
   */
  async onOwnerArchived(paseo: PaseoApi, agentId: string): Promise<void> {
    const archived = (await paseo.agents.ref(agentId).refresh())?.agent;
    const project = archived?.labels[TARO_LABELS.project];
    const ticketId = archived?.labels[TARO_LABELS.ticket];
    if (archived === undefined || project === undefined || ticketId === undefined || archived.labels[TARO_LABELS.role] !== "owner") return;
    // A relaunch (crash recovery, resume, a fresh owner) archives the old owner while the work goes on:
    // its daemons stay for the new one; Done or Cancelled stops them later. The archive event may come
    // while the relaunch runs or after it, when the new owner is live.
    const replaced = this.replacing.has(`${project}:${ticketId.toUpperCase()}`) || (await this.otherLiveOwner(paseo, project, ticketId, agentId));
    // Otherwise its test daemons and its child tickets' go with it (TR-263): parked or archived, nobody uses them any more.
    if (!replaced) await stopOwnerDaemons(project, ticketId, "its owner was archived").catch((error: unknown) => reportFailure(`[taro] stopping ${ticketId}'s test daemons:`, error));
    await serialized(`tracker-changed:${project}`, async () => {
      // A relaunch that then fails leaves the slot free unannounced; the minute idle check wakes the manager for it.
      if (this.replacing.has(`${project}:${ticketId.toUpperCase()}`)) return;
      const config = await requireProjectConfig(project);
      const paths = await projectPaths(project);
      const tickets = await listTickets(paths.tracker);
      const freed = tickets.find((candidate) => dependsOn([ticketId], candidate.id));
      if (freed === undefined || freed.parentTaskId !== null || !holdsSlot(freed.status) || queuedTickets(tickets).length === 0) return;
      const count = await this.recountQueue(paseo, project, tickets, config.maxParallelOwners, false, agentId);
      if (!count.freeSlot || count.startable.length === 0 || this.queueWatch(project).wokenFor === situationKey(count)) return;
      const manager = await fetchLiveAgent(paseo, config.managerAgentId);
      if (manager === null) return;
      const text = await message(TEMPLATES.ownerSlotFreed, { ticket: freed.id, status: freed.status, recount: await recountText(count) });
      await this.recovery.tellManagerWhenHeadroom(paseo, project, manager.id, text, () => this.woken(project, count, `${freed.id}'s owner was archived, freeing its slot`));
    });
  }

  /** New Queued tickets that could start now, with the manager idle: it may have miscounted (TR-062). */
  private async wakeForNewTickets(paseo: PaseoApi, project: string, tickets: readonly TicketSummary[], lastLook: ReadonlyMap<string, string>): Promise<void> {
    const config = await requireProjectConfig(project);
    const count = await this.recountQueue(paseo, project, tickets, config.maxParallelOwners);
    const fresh = newlyQueuedStartable(lastLook, count);
    const watch = this.queueWatch(project);
    if (fresh.length === 0 || watch.wokenFor === situationKey(count)) return;
    // A manager mid-turn is most likely dispatching the ticket it just filed; the minute check follows up.
    const manager = await fetchLiveAgent(paseo, config.managerAgentId);
    if (manager === null || manager.status !== "idle") return;
    trackQueue(watch, count, Date.now());
    const text = await message(TEMPLATES.ticketQueued, { tickets: fresh.join(", "), recount: await recountText(count) });
    await this.recovery.tellManagerWhenHeadroom(paseo, project, manager.id, text, () => this.woken(project, count, "a ticket was filed while a slot is free"));
  }

  /**
   * The minute check (TR-062), on TR-050's timer: for each project, recounts the queue, wakes an
   * idle manager once per situation, and climbs the ladder for tickets it still has not dispatched.
   * Returns whether any project's alerts may have changed.
   */
  async checkQueues(paseo: PaseoApi, now: number = Date.now()): Promise<boolean> {
    if (this.checkingQueues) return false;
    this.checkingQueues = true;
    let changed = false;
    try {
      for (const config of await listProjectConfigs()) {
        // One at a time with the project's tracker passes, so a new ticket's wake-up and this one never cross.
        const check = serialized(`tracker-changed:${config.project}`, () => this.checkQueue(paseo, config.project, now));
        changed = (await check.catch((error: unknown) => {
          reportFailure(`[taro] queue check for ${config.project} failed:`, error);
          return false;
        })) || changed;
      }
    } finally {
      this.checkingQueues = false;
    }
    return changed;
  }

  private async checkQueue(paseo: PaseoApi, project: string, now: number): Promise<boolean> {
    // A wake-up that did not go out is tried again now (TR-329): each failed try is logged by the pass, with its ticket.
    if (this.wakeRetries.has(project)) await this.trackerChanged(paseo, project).catch(() => undefined);
    // Pauses run out and queued resumes take freed slots on the same minute, before the manager hears of a slot (TR-088).
    const paused = await this.advancePauses(paseo, project, now).catch((error: unknown) => {
      reportFailure(`[taro] pause check for ${project} failed:`, error);
      return false;
    });
    const relaunched = await this.relaunchClosedOwners(paseo, project, now).catch((error: unknown) => {
      reportFailure(`[taro] closed-owner check for ${project} failed:`, error);
      return false;
    });
    return (await this.checkQueueAfterPauses(paseo, project, now)) || paused || relaunched;
  }

  /**
   * TR-217: a daemon restart or crash cuts owners of tickets still being worked off mid-turn (one Paseo freed after an idle hour is left to wake on a message). Each gets a fresh
   * owner from its latest HANDOFF while a slot and thread headroom allow, oldest ticket first, with a
   * note on the ticket. Returns whether any started.
   */
  private async relaunchClosedOwners(paseo: PaseoApi, project: string, now: number): Promise<boolean> {
    const config = await requireProjectConfig(project);
    const paths = await projectPaths(project);
    const tickets = await listTickets(paths.tracker);
    // A ticket worked outside Paseo keeps its closed owner closed: that session works it now.
    const candidates = (await this.pauseCandidates(project, tickets)).filter(({ ticket }) => !isExternalHostTicket(ticket));
    const owners = await markRestedOwners((await projectAgents(paseo, project)).filter((agent) => agent.labels[TARO_LABELS.role] === "owner"), this.state);
    const stored = await this.state.allDecisions();
    // An owner's open question, or one withdrawn when its owner went away, is the user's to answer.
    const waitingOnUser = new Set(
      tickets
        .filter((ticket) => stored.some((decision) => decision.project === project && decision.agentRole === "owner" && decision.status === "open" && decision.ticket?.toUpperCase() === ticket.id.toUpperCase()) || questionsToCarry(stored, project, ticket.id).length > 0)
        .map((ticket) => ticket.id.toUpperCase()),
    );
    const due = ticketsWithClosedOwner(candidates.map(({ ticket, notes }) => ({ id: ticket.id, status: ticket.status, parentTaskId: ticket.parentTaskId, notes })), owners, now, waitingOnUser);
    let started = false;
    for (const id of due) {
      const count = await this.recountQueue(paseo, project, tickets, config.maxParallelOwners, true);
      if (!count.freeSlot) break;
      const previous = owners.filter((owner) => dependsOn([owner.labels[TARO_LABELS.ticket] ?? ""], id)).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0];
      const at = new Date(now).toISOString();
      try {
        const agentId = await this.relaunchOwner(paseo, project, id);
        await appendTicketNote(paths.tracker, id, ownerRelaunchedText(at, previous?.id ?? "(none)", agentId));
        console.log(`[taro] ${project}: Paseo closed ${id}'s owner; started a fresh owner ${agentId}`);
        started = true;
      } catch (error: unknown) {
        // Counted towards the hourly limit, and one ticket's failure never stops the next.
        reportFailure(`[taro] ${project}: relaunching ${id}'s closed owner failed:`, error);
        await appendTicketNote(paths.tracker, id, ownerRelaunchFailedText(at, error instanceof Error ? error.message : String(error))).catch(() => undefined);
      }
    }
    return started;
  }

  private async checkQueueAfterPauses(paseo: PaseoApi, project: string, now: number): Promise<boolean> {
    const config = await requireProjectConfig(project);
    const paths = await projectPaths(project);
    const tickets = await listTickets(paths.tracker);
    const count = await this.recountQueue(paseo, project, tickets, config.maxParallelOwners);
    const watch = await this.loadQueueWatch(project);
    const alertsBefore = this.queueAlertKey(project, watch, now);
    const storedBefore = ladderSnapshot(watch);
    trackQueue(watch, count, now);
    if (ladderSnapshot(watch) !== storedBefore) await this.saveQueueWatch(project, watch);
    if (watch.queuedAt.size === 0) return alertsBefore !== "";

    const manager = await fetchLiveAgent(paseo, config.managerAgentId);
    const managerState = manager === null ? null : await this.state.agent(manager.id);
    const lastTurnEnded = managerState?.lastTurnEndedAt ?? null;
    if (
      manager !== null &&
      shouldWakeIdleManager({
        count,
        managerMidTurn: manager.status !== "idle",
        lastTurnEndedAt: lastTurnEnded === null ? null : Date.parse(lastTurnEnded),
        lastWokenFor: watch.wokenFor,
        now,
      })
    ) {
      const text = await message(TEMPLATES.queueIdle, { tickets: count.startable.join(", "), recount: await recountText(count) });
      await this.recovery.tellManagerWhenHeadroom(paseo, project, manager.id, text, () => this.woken(project, count, "the manager was idle with a ticket that could start"));
    }

    const alerted = newlyAlerted(watch, now);
    if (alerted.length > 0) {
      console.warn(`[taro] ${project}: ${alerted.join(", ")} queued with a free slot and not dispatched; alert raised`);
      await this.noteTickets(project, alerted, `QUEUE-ALERT ${new Date(now).toISOString()} — still queued with a free slot after the manager was told; the board and Inbox show an alert.`);
    }

    const condition = managerCondition(manager === null ? null : { status: manager.status, updatedAt: manager.updatedAt, stalled: managerState?.stalled ?? false }, now);
    this.managerConditions.set(project, condition);
    const withheld = newlyWithheld(watch, count, condition, now);
    if (withheld.length > 0) {
      console.warn(`[taro] ${project}: ${withheld.join(", ")} still queued with a free slot; not restarting the manager, as the ladder already did within the hour`);
      await this.noteTickets(project, withheld, `QUEUE-RESTART ${new Date(now).toISOString()} — still queued with a free slot, but the plugin already restarted the manager within the hour, so it does not again; the alert stays up.`);
    }
    let due = restartDue(watch, count, condition, now);
    // The user may have answered the alert in the manager's own tab, which Taro does not see: its timeline does.
    if (due.length > 0 && manager !== null) {
      const typed = await this.lastTypedToManager(paseo, manager.id);
      if (typed === undefined) due = [];
      else if (typed !== null && typed >= (alertRaisedAt(watch, due) ?? now)) {
        watch.userToldManagerAt = Math.max(watch.userToldManagerAt ?? typed, typed);
        due = restartDue(watch, count, condition, now);
      }
    }
    if (due.length > 0) await this.restartForQueue(paseo, project, manager, due, count, condition, now);
    return alerted.length > 0 || this.queueAlertKey(project, watch, now) !== alertsBefore || due.length > 0;
  }

  /**
   * What the queued alert says, to tell whether this check changed it: its tickets and the manager's
   * condition its text follows, not the text itself, whose minutes tick on every check.
   */
  private queueAlertKey(project: string, watch: QueueWatch, now: number): string {
    const condition = this.managerConditions.get(project) ?? "busy";
    return queuedAlerts(watch, now, condition)
      .map((alert) => `${condition}:${alert.tickets.join(",")}`)
      .join("\n");
  }

  /** When the user last typed to the manager themselves; undefined when its timeline cannot be read (no restart on a guess). */
  private async lastTypedToManager(paseo: PaseoApi, managerId: string): Promise<number | null | undefined> {
    const page = await paseo.agents
      .ref(managerId)
      .timeline.refetch({ direction: "tail", limit: 40, projection: "projected" })
      .catch(() => null);
    return page === null ? undefined : lastHumanMessageAt(page.entries);
  }

  /** The ladder's last step: a fresh manager through the usual restart, told why and given the recount. */
  private async restartForQueue(paseo: PaseoApi, project: string, manager: PaseoAgent | null, due: readonly string[], count: Recount, condition: string, now: number): Promise<void> {
    const watch = await this.loadQueueWatch(project);
    const start = Math.min(...due.map((id) => watch.wokenAt.get(id) ?? watch.queuedAt.get(id) ?? now));
    const why = await message(TEMPLATES.managerQueueRestart, {
      tickets: due.join(", "),
      minutes: String(Math.floor((now - start) / 60_000)),
      handoff: await managerHandoffPath(project),
      recount: await recountText(count),
    });
    const at = new Date(now).toISOString();
    try {
      const restarted = await restartManager(paseo, project, { queue: this.queue, why, evenMidTurn: condition === "unresponsive" && manager !== null && isMidTurn(manager) });
      markRestarted(watch, due, count, now, true);
      await this.saveQueueWatch(project, watch);
      console.warn(`[taro] ${project}: restarted the ${condition} manager ${manager?.id ?? "?"} as ${restarted.agentId}: ${due.join(", ")} stayed queued with a free slot`);
      await this.noteTickets(project, due, `QUEUE-RESTART ${at} — still queued with a free slot 20 minutes after the manager was told; the plugin restarted the ${condition} manager ${manager?.id ?? "?"} as ${restarted.agentId} (at most one such restart per project an hour).`);
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : String(error);
      markRestarted(watch, due, count, now, false);
      await this.saveQueueWatch(project, watch);
      if (!isStopping()) console.error(`[taro] ${project}: restarting the manager for ${due.join(", ")} failed: ${reason}`);
      await this.noteTickets(project, due, `QUEUE-RESTART ${at} — the plugin tried to restart the manager for this queued ticket and failed (${reason}); the alert stays up.`);
    }
  }

  /** The queued-with-a-free-slot alerts for a project's board and Inbox. */
  queueAlerts(project: string, now: number = Date.now()): BoardAlert[] {
    const watch = this.queues.get(project);
    // An alert needs ten minutes of minute checks, each recording the condition; "busy" covers only failed ones.
    return watch === undefined ? [] : queuedAlerts(watch, now, this.managerConditions.get(project) ?? "busy");
  }

  /** The user dismissed the alert for these tickets: it comes down and the ladder stops for them until they leave the queue. */
  async dismissQueueAlert(project: string, tickets: readonly string[]): Promise<void> {
    const watch = await this.loadQueueWatch(project);
    for (const ticket of tickets) watch.dismissed.add(ticket);
    await this.saveQueueWatch(project, watch);
    console.log(`[taro] ${project}: the user dismissed the queued alert for ${tickets.join(", ")}`);
  }

  /** The user sent the manager a message from Taro: acting on an alert that way stops the restart. */
  userToldManager(project: string, now: number = Date.now()): void {
    this.queueWatch(project).userToldManagerAt = now;
  }

  /** Statuses this plugin knows; used to sanity-check a ticket a user moved by hand. */
  static readonly statuses = TICKET_STATUSES;

  /** Commits now (after the plugin wrote to the tracker itself). */
  async commit(project: string): Promise<void> {
    await this.trackers.commit(project);
  }
}

async function recountText(count: Recount): Promise<string> {
  return message(TEMPLATES.recount, recountFields(count));
}

/** What merged for a Done ticket (TR-147): its newest ACCEPTANCE record's merge field. */
async function mergeText(tracker: string, ticket: string): Promise<string> {
  const detail = await viewTicket(tracker, ticket).catch(() => null);
  return acceptanceMerge(detail?.implementationNotes ?? null) ?? "no ACCEPTANCE record";
}

/** A message with an empty optional paragraph (an unfilled `{{afterDone}}`) left out. */
function withoutEmptyParagraphs(text: string): string {
  return text.replace(/\n{3,}/g, "\n\n");
}

/** What of the ladder is kept on disk, to tell whether it changed. */
function ladderSnapshot(watch: QueueWatch): string {
  return JSON.stringify([watch.restarts, [...watch.dismissed].sort()]);
}

/**
 * A card asked outside Paseo, answered from Paseo: one locked write of the ticket file (the card and its ANSWER note),
 * the same `taro card answer` makes, so the first answer from either app wins. No agent is looked up or messaged:
 * the session that asked reads the ticket (`taro card show --wait`).
 */
async function answerTracker(
  tracker: { project: string; ticket: string; cardId: string },
  label: string | null,
  text: string,
  from: "screen" | "tab",
  answers: readonly QuestionAnswer[],
): Promise<void> {
  if (answers.length > 0) throw new Error("A card asked outside Paseo takes one answer: an option, words, or both.");
  const by = `the user, from ${from === "tab" ? "the agent's tab" : "the Taro screen"}`;
  await answerTrackerCard((await projectPaths(tracker.project)).tracker, tracker.ticket, tracker.cardId, { label, text, by });
}

function acceptKey(project: string, ticket: string): string {
  return `${project}\n${ticket}`;
}

/**
 * What Accept merges (`merging`, the card's words; null for nothing), the instruction an owner gets
 * if the plugin hands it over, and `missing`: why nothing can merge at all (no reviewed head or PR).
 */
function acceptPlan(config: ProjectConfig, detail: TicketDetail): { merging: string | null; instruction: string; missing: string | null } {
  const notes = detail.implementationNotes;
  if (detail.labels.includes("investigation")) return { merging: null, instruction: "Record ACCEPTANCE with my words and set the ticket Done.", missing: null };
  if (!config.acceptAlsoMerges) return { merging: null, instruction: "Do not merge; record ACCEPTANCE with my words and set the ticket Done.", missing: null };
  if (config.delivery === "pull-request") {
    const instruction = pullRequestMergeInstruction(notes, detail.finalSummary, { method: config.mergeMethod, baseBranch: config.baseBranch, repoPath: config.repoPath });
    return { merging: "the pull request", instruction, missing: deliveryMissing(config, false, notes, detail.finalSummary) };
  }
  const instruction = localMergeInstruction(notes, config.baseBranch, config.repoPath);
  return { merging: `into ${config.baseBranch}`, instruction, missing: deliveryMissing(config, false, notes, detail.finalSummary) };
}
