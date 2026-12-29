/**
 * The board, assembled on the daemon (spec §5): the tracker's tickets, the
 * project's live agents by label, and the plugin's own state, joined into cards.
 */
import { stat } from "node:fs/promises";
import { hostname } from "node:os";
import { hostName, sameHost } from "../shared/host-name";
import { thisHostName } from "./host-setting";

import { latestActivity, type Activity } from "../shared/activity";
import { backgroundWait, backgroundWorkFromTimeline, type BackgroundWait, type BackgroundWorkItem, type TimelineEntryLike } from "../shared/background-work";
import { ticketFileAlerts } from "../shared/alerts";
import { boardColumn, childrenWorking, complexityOf, FIRST_PAGE, hasStarted, newestOwner, PAGED_COLUMNS, pageColumns, questionsForUser, ticketAgents, waitingOnUser } from "../shared/board";
import { DirectCancelUnavailable } from "./daemon-cancel";
import { readBackgroundWork } from "./daemon-background-work";
import { paseoHome } from "./data-dir";
import { markRestedOwners } from "./rested-owners";
import { offersCompact } from "../shared/compact";
import { parseEvidence, type ParsedEvidence } from "../shared/evidence";
import { isExternalHostTicket } from "../shared/external-host";
import { acceptedRecord, deliveryMissing, claimedBy, executionMachine, notMergedRecord, pullRequestMerged, pullRequestUrl, type AcceptedRecord, type NotMergedRecord } from "../shared/execution";
import type { Board, BoardPaging, Card, EvidenceView, TicketDetailView } from "../shared/contracts";
import { latestMilestone, type Milestone } from "../shared/milestones";
import { deliveredLine, firstAsk } from "../shared/needs-you";
import { dependsOn } from "../shared/owner-cap";
import { pastTicketAgents } from "../shared/past-agents";
import { pullRequestBodyProblem, pullRequestBodyWarning, pullRequestTemplateWaived } from "../shared/pull-request-template";
import { createPullRequestStates } from "./pull-request-states";
import { hasRepositoryTemplate } from "./repository-template";
import { pauseRefusal, pauseView, type PauseView } from "../shared/pause";
import { holdReason, queuedTickets, recount, type Recount } from "../shared/queue-check";
import { queuedSlot, queuedWait } from "../shared/queued-wait";
import { offersRelaunch } from "../shared/relaunch";
import { closeRoundRefusal, reopenRefusal, reopenRound, roundFinalSummary } from "../shared/reopen";
import { offersSpecChange } from "../shared/spec-change";
import { isSubagentRole, roleFromLabel, TARO_LABELS } from "../shared/project";
import { boardAlerts, type BoardAlert } from "../shared/recovery";
import { decisionsOfLiveAgents, parseTrackerKey, trackerDecision, withTrackerCards, type StoredDecision } from "../shared/state";
import type { TrackerAgent, TrackerCard } from "../shared/tracker-cards";
import { currentSuggestions, parseSuggestions, suggestionKey, withoutFixedActions } from "../shared/suggestions";
import { isMidTurn, projectAgents, projectArchivedAgents } from "./agents";
import { statePath } from "./data-dir";
import { liveListEntry, recordLiveList } from "./live-list";
import type { ProjectStage } from "../shared/workflow-stage";
import { judgeTicketEvidence, ticketEvidence, ticketMockups } from "./evidence";
import { readHeadroom } from "./headroom";
import { readJsonIfPresent, readTextIfPresent, writeJsonAtomically } from "./files";
import type { PaseoAgent, PaseoApi } from "./host-types";
import { listProjectConfigs, projectPaths, readProjectConfig } from "./projects";
import { serialized } from "./serialize";
import { pastPlan, previousPlan } from "./plan-history";
import type { PluginState } from "./state";
import { agentBrief } from "./summaries";
import { isHidden } from "../shared/ticket-hide";
import { childRecords, listTickets, ticketProblems, viewTicket } from "./tickets";

const UNDER_WAY = new Set(["Planning", "In Progress", "Reviewing", "Awaiting acceptance", "Blocked"]);

/** What only the ticket's records say: the host an EXECUTION record names, when not this machine, its pull request, its latest MILESTONE and its EVIDENCE record. */
async function recordedFacts(
  trackerPath: string,
  ticketId: string,
): Promise<{
  hostElsewhere: string | null;
  pullRequest: string | null;
  pullRequestMerged: boolean;
  latestMilestone: Milestone | null;
  stage: ProjectStage;
  evidenceRecord: ParsedEvidence | null;
  accepted: AcceptedRecord | null;
  notMerged: NotMergedRecord | null;
  finalSummary: string | null;
  notes: string | null;
  trackerCards: TrackerCard[];
  trackerAgents: TrackerAgent[];
}> {
  try {
    const detail = await viewTicket(trackerPath, ticketId);
    const host = executionMachine(detail.implementationNotes);
    const thisHost = await thisHostName();
    return {
      hostElsewhere: host !== null && !sameHost(host, thisHost, hostname()) ? hostName(host, null) : null,
      pullRequest: pullRequestUrl(detail.implementationNotes, detail.finalSummary),
      pullRequestMerged: pullRequestMerged(detail.implementationNotes),
      latestMilestone: latestMilestone(detail.implementationNotes),
      stage: detail.stage ?? "stable",
      evidenceRecord: parseEvidence(detail.implementationNotes, detail.stage),
      accepted: acceptedRecord(detail.implementationNotes),
      notMerged: notMergedRecord(detail.implementationNotes),
      finalSummary: detail.finalSummary ?? null,
      notes: detail.implementationNotes,
      // From the same read: a ticket file holds its cards and agents.
      trackerCards: detail.trackerCards ?? [],
      trackerAgents: detail.trackerAgents ?? [],
    };
  } catch {
    return { stage: "stable", hostElsewhere: null, pullRequest: null, pullRequestMerged: false, latestMilestone: null, evidenceRecord: null, accepted: null, notMerged: null, finalSummary: null, notes: null, trackerCards: [], trackerAgents: [] };
  }
}

/**
 * Records change only when the ticket file does, so a read is reused while `updatedAt` holds.
 * Two writes within one second share a stamp, so a short age bound still catches the second.
 */
const FACTS_CACHE_MS = 60_000;
const factsCache = new Map<string, { updatedAt: string; at: number; facts: Promise<Awaited<ReturnType<typeof recordedFacts>>> }>();

function cachedRecordedFacts(trackerPath: string, ticketId: string, updatedAt: string | null): ReturnType<typeof recordedFacts> {
  if (updatedAt === null) return recordedFacts(trackerPath, ticketId);
  const key = `${trackerPath}\n${ticketId}`;
  const cached = factsCache.get(key);
  if (cached !== undefined && cached.updatedAt === updatedAt && Date.now() - cached.at < FACTS_CACHE_MS) return cached.facts;
  const facts = recordedFacts(trackerPath, ticketId);
  factsCache.set(key, { updatedAt, at: Date.now(), facts });
  return facts;
}

/** Archived agents only feed the finished-agents chips and grow without end, so they are listed less often than live ones. */
const ARCHIVED_CACHE_MS = 30_000;
const archivedCache = new Map<string, { at: number; agents: Promise<PaseoAgent[]> }>();

function cachedArchivedAgents(paseo: PaseoApi, project: string): Promise<PaseoAgent[]> {
  const cached = archivedCache.get(project);
  if (cached !== undefined && Date.now() - cached.at < ARCHIVED_CACHE_MS) return cached.agents;
  const agents = projectArchivedAgents(paseo, project);
  archivedCache.set(project, { at: Date.now(), agents });
  agents.catch(() => archivedCache.delete(project));
  return agents;
}

/**
 * A running owner's latest tool call (TR-080), from a short tail of its timeline: one read per running
 * owner, reused for a few seconds, so the board's polling stays cheap (TR-069).
 */
const ACTIVITY_CACHE_MS = 10_000;
const activityCache = new Map<string, { at: number; activity: Promise<Activity | null> }>();

function cachedActivity(paseo: PaseoApi, agent: PaseoAgent | null): Promise<Activity | null> {
  if (agent === null || (agent.status !== "running" && agent.status !== "initializing")) return Promise.resolve(null);
  const cached = activityCache.get(agent.id);
  if (cached !== undefined && Date.now() - cached.at < ACTIVITY_CACHE_MS) return cached.activity;
  const activity = paseo.agents
    .ref(agent.id)
    .timeline.refetch({ direction: "tail", limit: 12, projection: "projected" })
    .then((page) => latestActivity(page.entries))
    .catch(() => null);
  activityCache.set(agent.id, { at: Date.now(), activity });
  for (const [id, entry] of activityCache) if (Date.now() - entry.at > ACTIVITY_CACHE_MS) activityCache.delete(id);
  return activity;
}

/**
 * What a live owner waits on in the background (TR-306). Paseo's own list first: the agent's count when
 * the plugin API carries it (none skips the rest), else the daemon asked over its websocket; only when
 * neither answers, the owner's timeline, which can miss a start older than its tail. One read per owner,
 * reused for a few seconds like the activity.
 */
const BACKGROUND_CACHE_MS = 10_000;
const BACKGROUND_TAIL = 60;
const backgroundCache = new Map<string, { at: number; wait: Promise<BackgroundWait | null> }>();
const timelineFallbackReported = new Set<string>();

async function backgroundWorkOf(paseo: PaseoApi, agent: PaseoAgent): Promise<BackgroundWorkItem[]> {
  const summary: unknown = Reflect.get(agent, "backgroundWork");
  const count = typeof summary === "object" && summary !== null ? Reflect.get(summary, "count") : undefined;
  if (count === 0) return [];
  try {
    return await readBackgroundWork(agent.id, { home: paseoHome() });
  } catch (error) {
    if (!(error instanceof DirectCancelUnavailable)) throw error;
    // Said once per reason: the board polls, and a daemon that cannot be asked stays that way.
    if (!timelineFallbackReported.has(error.message)) {
      timelineFallbackReported.add(error.message);
      console.warn(`[taro] reading background work from the timeline: ${error.message}`);
    }
  }
  const page = await paseo.agents.ref(agent.id).timeline.refetch({ direction: "tail", limit: BACKGROUND_TAIL, projection: "projected" });
  return backgroundWorkFromTimeline(page.entries as unknown as TimelineEntryLike[]);
}

function cachedBackgroundWait(paseo: PaseoApi, agent: PaseoAgent | null): Promise<BackgroundWait | null> {
  if (agent === null || agent.status === "error" || agent.status === "closed") return Promise.resolve(null);
  const cached = backgroundCache.get(agent.id);
  if (cached !== undefined && Date.now() - cached.at < BACKGROUND_CACHE_MS) return cached.wait;
  const wait = backgroundWorkOf(paseo, agent)
    .then(backgroundWait)
    .catch(() => null);
  backgroundCache.set(agent.id, { at: Date.now(), wait });
  for (const [id, entry] of backgroundCache) if (Date.now() - entry.at > BACKGROUND_CACHE_MS) backgroundCache.delete(id);
  return wait;
}

/** TR-250: the default PR template applies to pull-request delivery in a repository with no template of its own. */
async function defaultTemplateApplies(config: { delivery: string; repoPath: string } | null): Promise<boolean> {
  return config !== null && config.delivery === "pull-request" && !(await hasRepositoryTemplate(config.repoPath));
}

/** The warning once delivered, unless the owner recorded why the template does not fit; null until gh has answered. */
function bodyWarning(status: string, pullRequest: string | null, notes: string | null): string | null {
  if (status !== "Awaiting acceptance" || pullRequest === null || pullRequestTemplateWaived(notes)) return null;
  const description = pullRequestStates.description(pullRequest);
  const problem = description === null ? null : pullRequestBodyProblem(description);
  return problem === null ? null : pullRequestBodyWarning(problem);
}

/** Not forgotten after an action: a merge at Accept shows from its record at once. */
const pullRequestStates = createPullRequestStates();

/** One read serves every caller for a moment: the screen, the Inbox and the sidebar all poll. */
const BOARD_CACHE_MS = 2_000;
const boardCache = new Map<string, { at: number; board: Promise<Board> }>();

/** Readers asking for the same pages share one read: the limits as the first page fills them in, and the included ids in order. */
function boardCacheKey(project: string, paging: BoardPaging): string {
  const limits = PAGED_COLUMNS.map((column) => paging.limits?.[column] ?? FIRST_PAGE);
  return JSON.stringify([project, limits, [...new Set(paging.include ?? [])].sort()]);
}

/** The board with each paged column's newest page (TR-082); callers that leave `paging` out get the first page. */
export function loadBoard(paseo: PaseoApi, state: PluginState, project: string, queueAlerts: readonly BoardAlert[] = [], paging: BoardPaging = {}): Promise<Board> {
  const key = boardCacheKey(project, paging);
  const cached = boardCache.get(key);
  // The queue check's alerts (TR-062) live in memory and are added fresh on every read.
  const withQueue = (board: Board): Board => (queueAlerts.length === 0 ? board : { ...board, alerts: [...board.alerts, ...queueAlerts] });
  if (cached !== undefined && Date.now() - cached.at < BOARD_CACHE_MS) return cached.board.then(withQueue);
  const board = readBoard(paseo, state, project, paging);
  for (const [other, entry] of boardCache) if (Date.now() - entry.at >= BOARD_CACHE_MS) boardCache.delete(other);
  boardCache.set(key, { at: Date.now(), board });
  board.catch(() => boardCache.delete(key));
  return board.then(withQueue);
}

/** Forgets cached boards after an action, so the next read shows its effect. */
export function invalidateBoards(): void {
  boardCache.clear();
  factsCache.clear();
  archivedCache.clear();
  activityCache.clear();
}

/** The manager and its own subagents, which carry no ticket, asking permission: the manager first, then the newest (TR-096). */
function managerAskers(agents: readonly PaseoAgent[]): PaseoAgent[] {
  const ofManager = agents.filter((agent) => {
    const role = roleFromLabel(agent.labels[TARO_LABELS.role]);
    return agent.pendingPermissions.length > 0 && (role === "manager" || (role !== null && isSubagentRole(role) && agent.labels[TARO_LABELS.ticket] === undefined));
  });
  const rank = (agent: PaseoAgent) => (agent.labels[TARO_LABELS.role] === "manager" ? 0 : 1);
  return ofManager.sort((left, right) => rank(left) - rank(right) || right.updatedAt.localeCompare(left.updatedAt));
}

function groupByTicket(agents: readonly PaseoAgent[]): Map<string, PaseoAgent[]> {
  const byTicket = new Map<string, PaseoAgent[]>();
  for (const agent of agents) {
    const ticket = agent.labels[TARO_LABELS.ticket];
    if (ticket !== undefined) byTicket.set(ticket, [...(byTicket.get(ticket) ?? []), agent]);
  }
  return byTicket;
}

async function readBoard(paseo: PaseoApi, state: PluginState, project: string, paging: BoardPaging): Promise<Board> {
  const paths = await projectPaths(project);
  // Live agents come from their own list, so a long archive can never push a live owner past its page limit.
  const [tickets, problems, agents, archived, decisions, agentStates, headroom] = await Promise.all([
    listTickets(paths.tracker),
    ticketProblems(paths.tracker),
    projectAgents(paseo, project),
    cachedArchivedAgents(paseo, project).catch(() => []),
    state.allDecisions(),
    state.allAgents(),
    readHeadroom(),
  ]);

  // An owner Paseo freed after an idle hour stays its ticket's owner on the board: Accept and the chat reach it, and a message loads it.
  await markRestedOwners(agents, { agent: async (id) => agentStates[id] ?? null });
  const projectConfig = await readProjectConfig(project).catch(() => null);
  const bodyChecked = await defaultTemplateApplies(projectConfig);
  const byTicket = groupByTicket(agents);
  const archivedByTicket = groupByTicket(archived);
  // Only questions a live agent asked: one archived outside the plugin may not be withdrawn yet.
  const openDecisions = decisionsOfLiveAgents(
    decisions.filter((decision) => decision.project === project),
    new Set(agents.map((agent) => agent.id)),
  );

  // For `taro board` outside Paseo: who is live now, and whose open cards are still asked.
  await recordLiveList(liveListEntry(project, agents, agentStates, openDecisions.map((decision) => decision.key), new Date(Date.now()).toISOString())).catch((error: unknown) =>
    console.warn(`[taro] could not write ${project}'s live list: ${error instanceof Error ? error.message : String(error)}`),
  );

  const childrenOf = new Map<string, { id: string; title: string; status: string }[]>();
  for (const ticket of tickets) {
    if (!isHidden(ticket) && ticket.parentTaskId !== null) childrenOf.set(ticket.parentTaskId, [...(childrenOf.get(ticket.parentTaskId) ?? []), { id: ticket.id, title: ticket.title, status: ticket.status }]);
  }

  // Placing a ticket needs only the list, live agents and under-way records; a full card is built only for the page (TR-082).
  const placed = await Promise.all(
    // A hidden ticket is off the board and out of its parent's children, but the queue still sees it as a dependency.
    tickets.filter((ticket) => !isHidden(ticket)).map(async (ticket) => {
      const { owner, subagents: ownSubagents, childSubagents, columnAgent, askers } = ticketAgents(ticket.id, ticket.parentTaskId, byTicket, ticket.status, (childrenOf.get(ticket.id) ?? []).map((child) => child.id));
      // A parent's detail also lists its children's live subagents (TR-212).
      const liveSubagents = [...ownSubagents, ...childSubagents];
      // A child not started has no status of its own: its parent owner's line is about other work (TR-080).
      const ownLine = ticket.parentTaskId === null || hasStarted(ticket.status);
      const ownerState = owner === null ? null : agentStates[owner.id] ?? null;
      const finished = ticket.status === "Done" || ticket.status === "Cancelled";
      const needsHost = owner === null && UNDER_WAY.has(ticket.status);
      // Reading a ticket reads its whole file: only under-way cards show what it holds, and only once per change.
      // A Ready or Queued ticket is read too, as it may be parked (TR-088, TR-166).
      const facts = UNDER_WAY.has(ticket.status) || ticket.status === "Ready" || ticket.status === "Queued" ? await cachedRecordedFacts(paths.tracker, ticket.id, ticket.updatedAt) : null;
      // Cards asked outside Paseo come from that same read; an open one hides a Paseo question with its id.
      const trackerDecisions = finished ? [] : trackerDecisionsOf(project, ticket.id, facts?.trackerCards ?? []);
      const ticketDecisions = finished ? [] : withTrackerCards(openDecisions.filter((decision) => decision.ticket === ticket.id), trackerDecisions);
      // The record is cached with the other facts; whether its screenshot files exist is read each time.
      const accepted = ticket.status === "Awaiting acceptance" ? facts?.accepted ?? null : null;
      const elsewhere = needsHost ? facts?.hostElsewhere ?? null : null;
      const pausing = ticketPause(ticket, owner, facts);
      // Held back for want of a delivery record (TR-254): the owner's to complete, so it is not the user's move.
      const held = ticket.status === "Awaiting acceptance" && projectConfig !== null && facts !== null ? deliveryMissing(projectConfig, ticket.labels.includes("investigation"), facts.notes, facts.finalSummary) : null;
      const column = boardColumn({
        status: ticket.status,
        ownerElsewhere: elsewhere !== null,
        agent: columnAgent === null ? null : { status: columnAgent.status, pendingPermissions: columnAgent.pendingPermissions.length },
        lastStatus: ownLine ? ownerState?.lastStatus?.state ?? null : null,
        openQuestions: questionsForUser(ticketDecisions),
        stalledAfterNudge: ownerState?.stalled ?? false,
        crashedOut: ownLine && ownerState?.stalled === true && ownerState.stalledReason !== null,
        accepted: accepted !== null || held !== null,
        parked: pausing.pause?.state === "paused",
        queuedToResume: pausing.pause?.state === "queued-to-resume",
        externalHost: isExternalHostTicket(ticket),
        restingOwner: owner?.status === "closed",
      });
      const working = childrenWorking((childrenOf.get(ticket.id) ?? []).map((child) => child.id), liveSubagents);
      return { id: ticket.id, updatedAt: ticket.updatedAt, column, ticket, owner, liveSubagents, working, askers, ownLine, ownerState, ticketDecisions, trackerDecisions, facts, accepted, elsewhere, pausing };
    }),
  );
  const page = pageColumns(placed, paging.limits, paging.include);
  const queue = page.kept.some((entry) => entry.column === "queued") ? await queueRecount(project, paths.tracker, tickets, agents, headroom) : null;

  const cards: Card[] = await Promise.all(
    page.kept.map(async ({ ticket, column, owner, liveSubagents, working, askers, ownLine, ownerState, ticketDecisions, facts, accepted, elsewhere, pausing }) => {
      const subagents = liveSubagents.flatMap((agent) => {
        const role = roleFromLabel(agent.labels[TARO_LABELS.role]);
        return role !== null && isSubagentRole(role) ? [{ ...agentBrief(agent), role }] : [];
      });
      const investigation = ticket.labels.includes("investigation");
      // A Done card shows its PR (TR-114), a Queued one what it waits on (TR-138): read only for the cards on the page.
      const pageFacts = column === "done" || column === "queued" ? await cachedRecordedFacts(paths.tracker, ticket.id, ticket.updatedAt) : facts;
      const pullRequestFacts = column === "done" ? pageFacts : facts;
      const pullRequest = pullRequestFacts?.pullRequest ?? null;
      const waits =
        column === "queued"
          ? queuedWait({
              id: ticket.id,
              dependencies: ticket.dependencies,
              holdReason: holdReason(pageFacts?.notes ?? null),
              tickets,
              slot: queue === null ? null : queuedSlot(queue.count, ticket.id, queue.managerRunning),
              needsHost: queue?.count.needsHost.find((entry) => entry.id === ticket.id)?.host ?? null,
              claimedBy: queue?.count.claimed.find((entry) => entry.id === ticket.id)?.host ?? null,
            })
          : null;
      const evidence = ticket.status === "Awaiting acceptance" && facts !== null ? await judgeTicketEvidence(project, { ...ticket, stage: facts.stage }, facts.evidenceRecord) : null;
      const archivedAgents = archivedByTicket.get(ticket.id) ?? [];
      const pastById = new Map(archivedAgents.map((agent) => [agent.id, agent]));
      const past = pastTicketAgents(
        archivedAgents.map((agent) => ({ id: agent.id, role: agent.labels[TARO_LABELS.role] ?? "", archivedAt: agent.archivedAt, updatedAt: agent.updatedAt })),
      ).flatMap((entry) => {
        const agent = pastById.get(entry.id);
        return agent === undefined ? [] : [{ ...agentBrief(agent), role: entry.role, archivedAt: entry.archivedAt }];
      });
      return {
        id: ticket.id,
        title: ticket.title,
        status: ticket.status,
        column,
        labels: ticket.labels,
        complexity: complexityOf(ticket.labels),
        investigation,
        parent: ticket.parentTaskId,
        children: childrenOf.get(ticket.id) ?? [],
        childrenWorking: working,
        acceptanceDone: ticket.acceptanceCriteriaCompleted,
        acceptanceTotal: ticket.acceptanceCriteriaCount,
        updatedAt: ticket.updatedAt,
        owner: owner === null ? null : agentBrief(owner),
        ownerElsewhere: elsewhere,
        pullRequest,
        pullRequestMerged: pullRequestFacts?.pullRequestMerged ?? false,
        pullRequestState: pullRequest === null ? null : pullRequestStates.current(pullRequest),
        pullRequestBodyWarning: bodyChecked ? bodyWarning(ticket.status, pullRequest, facts?.notes ?? null) : null,
        deliveryMissing:
          ticket.status === "Awaiting acceptance" && projectConfig !== null && facts !== null
            ? deliveryMissing(projectConfig, investigation, facts.notes, facts.finalSummary)
            : null,
        lastStatus: ownLine ? ownerState?.lastStatus ?? null : null,
        stalled: ownerState?.stalled ?? false,
        stalledReason: ownerState?.stalled === true ? ownerState.stalledReason : null,
        decisions: ticketDecisions,
        subagents,
        pastAgents: past,
        latestMilestone: UNDER_WAY.has(ticket.status) ? facts?.latestMilestone ?? null : null,
        activity: UNDER_WAY.has(ticket.status) ? await cachedActivity(paseo, owner) : null,
        backgroundWait: UNDER_WAY.has(ticket.status) ? await cachedBackgroundWait(paseo, owner) : null,
        evidence,
        accepted,
        notMerged: ticket.status === "Awaiting acceptance" ? facts?.notMerged ?? null : null,
        // A finished ticket waits on nobody, whatever its agents still ask.
        permission: column === "done" ? null : firstAsk(askers),
        delivered: ticket.status === "Awaiting acceptance" ? deliveredLine(roundFinalSummary(facts?.notes ?? null, facts?.finalSummary ?? null)) : null,
        pause: pausing.pause,
        pausable: pausing.pausable,
        queuedWait: waits,
      };
    }),
  );

  const manager = agents.find((agent) => agent.labels[TARO_LABELS.role] === "manager" && agentStates[agent.id]?.stalled === true);
  const managerState = manager === undefined ? null : agentStates[manager.id] ?? null;
  const now = Date.now();
  return {
    project,
    cards,
    managerDecisions: openDecisions.filter((decision) => decision.ticket === null),
    ticketQuestions: waitingOnUser(withTrackerCards(openDecisions.filter((decision) => decision.ticket !== null), placed.flatMap((entry) => entry.trackerDecisions))).length,
    managerPermission: firstAsk(managerAskers(agents)),
    suggestions: await readSuggestions(project, tickets),
    headroom,
    alerts: [...boardAlerts(headroom, managerState?.stalledReason ?? null, now), ...ticketFileAlerts(problems)],
    loadedAt: new Date().toISOString(),
    totals: page.totals,
    offPage: page.offPage,
  };
}

/**
 * The plugin's recount of the queue (TR-062), as the manager's wake-ups give it, for the slot a startable
 * Queued card waits for (TR-142), and whether the project's manager, the agent the wake-ups go to, is
 * live to fill a free slot. Null for a project without a config.
 */
async function queueRecount(
  project: string,
  trackerPath: string,
  tickets: readonly { id: string; status: string; parentTaskId: string | null; dependencies: readonly string[]; updatedAt: string | null; labels: readonly string[] }[],
  agents: readonly PaseoAgent[],
  headroom: { current: number; max: number } | null,
): Promise<{ count: Recount; managerRunning: boolean } | null> {
  const config = await readProjectConfig(project).catch(() => null);
  if (config === null) return null;
  const queued = await Promise.all(
    queuedTickets(tickets).map(async (ticket) => {
      const notes = (await cachedRecordedFacts(trackerPath, ticket.id, ticket.updatedAt)).notes;
      return { id: ticket.id, dependencies: ticket.dependencies, notes, labels: ticket.labels, claimedBy: claimedBy(notes) };
    }),
  );
  const thisHost = await thisHostName();
  const count = recount({ thisHost, owners: agents, tickets, queued, cap: config.maxParallelOwners, threads: headroom === null ? null : { current: headroom.current, max: headroom.max } });
  const managerRunning = config.managerAgentId !== "" && agents.some((agent) => agent.id === config.managerAgentId && agent.status !== "closed");
  return { count, managerRunning };
}

/** A ticket's pause (TR-088) and whether Pause is offered, from its recorded facts and whether its owner is alive. */
function ticketPause(
  ticket: { id: string; status: string; parentTaskId: string | null },
  owner: { status: string } | null,
  facts: { notes: string | null; accepted: AcceptedRecord | null } | null,
): { pause: PauseView | null; pausable: boolean } {
  if (facts === null || ticket.parentTaskId !== null) return { pause: null, pausable: false };
  const ownerAlive = owner !== null && owner.status !== "closed";
  return {
    pause: pauseView(facts.notes, ownerAlive, ticket.status),
    pausable: pauseRefusal({ id: ticket.id, status: ticket.status, parentTaskId: ticket.parentTaskId, notes: facts.notes }, facts.accepted !== null) === null,
  };
}

function trackerDecisionsOf(project: string, ticket: string, cards: readonly TrackerCard[]): StoredDecision[] {
  return cards.filter((card) => card.status === "open").map((card) => trackerDecision(project, ticket, card));
}

/**
 * One project's open tracker cards, from the reads the board makes (cached while the ticket is unchanged), so the
 * Inbox adds none of its own. A project whose tracker cannot be read shows none rather than hide the rest.
 */
async function projectTrackerDecisions(project: string): Promise<StoredDecision[]> {
  try {
    const tracker = (await projectPaths(project)).tracker;
    const open = (await listTickets(tracker)).filter((ticket) => ticket.status !== "Done" && ticket.status !== "Cancelled");
    const read = await Promise.all(open.map(async (ticket) => trackerDecisionsOf(project, ticket.id, (await cachedRecordedFacts(tracker, ticket.id, ticket.updatedAt)).trackerCards)));
    return read.flat();
  } catch (error) {
    console.warn(`[taro] could not read ${project}'s tracker cards: ${error instanceof Error ? error.message : String(error)}`);
    return [];
  }
}

/** Every project's name, for the Inbox's tracker cards; none when the configs cannot be listed. */
async function allProjects(): Promise<string[]> {
  try {
    return (await listProjectConfigs()).map((config) => config.project);
  } catch {
    return [];
  }
}

/** Open decisions across one project (or all), from live agents only, with open tracker cards, for the Inbox and the ticket panel. */
export async function liveOpenDecisions(paseo: PaseoApi, state: PluginState, project: string | null): Promise<StoredDecision[]> {
  const open = (await state.allDecisions()).filter((decision) => decision.status === "open" && (project === null || decision.project === project));
  const projects = [...new Set(open.map((decision) => decision.project))];
  const live = new Set((await Promise.all(projects.map((name) => projectAgents(paseo, name)))).flat().map((agent) => agent.id));
  const trackerProjects = project === null ? [...new Set([...(await allProjects()), ...projects])] : [project];
  const tracker = (await Promise.all(trackerProjects.map(projectTrackerDecisions))).flat();
  return withTrackerCards(decisionsOfLiveAgents(open, live), tracker);
}

/**
 * A decision by its key, any status: a tracker card's from its ticket file (read afresh, as its card is about to be
 * answered or drawn), any other from the plugin's state. Null when there is none.
 */
export async function findDecision(state: PluginState, key: string): Promise<StoredDecision | null> {
  const tracker = parseTrackerKey(key);
  if (tracker === null) return state.decision(key);
  const detail = await viewTicket((await projectPaths(tracker.project)).tracker, tracker.ticket).catch(() => null);
  const card = detail?.trackerCards.find((each) => each.id === tracker.cardId);
  return detail === null || card === undefined ? null : trackerDecision(tracker.project, detail.id, card);
}

/** A finished plan card's plan (TR-157), from the ticket's tracker history. */
export async function loadTicketPastPlan(project: string, ticketId: string, card: { answeredAt: string | null; askedAt: string | null }): Promise<string | null> {
  const tracker = (await projectPaths(project)).tracker;
  const detail = await viewTicket(tracker, ticketId);
  return pastPlan(tracker, detail.id, detail.implementationNotes, card);
}

/** A child's EVIDENCE record, read from its own ticket file each time (TR-187): the parent never keeps a copy. Null when it has none or cannot be read. */
async function childEvidence(project: string, tracker: string, childId: string): Promise<EvidenceView | null> {
  const child = await childRecords(tracker, childId).catch(() => null);
  if (child === null || parseEvidence(child.implementationNotes, child.stage) === null) return null;
  return ticketEvidence(project, child);
}

export async function loadTicketDetail(paseo: PaseoApi, project: string, ticketId: string): Promise<TicketDetailView> {
  const tracker = (await projectPaths(project)).tracker;
  const detail = await viewTicket(tracker, ticketId);
  const owners = (await projectAgents(paseo, project, "owner").catch(() => [])).filter((agent) => dependsOn([agent.labels[TARO_LABELS.ticket] ?? ""], detail.id));
  const owner = newestOwner(owners);
  const pausing = ticketPause(detail, owner, {
    notes: detail.implementationNotes,
    accepted: detail.status === "Awaiting acceptance" ? acceptedRecord(detail.implementationNotes) : null,
  });
  const hasRecord = parseEvidence(detail.implementationNotes, detail.stage) !== null;
  return {
    id: detail.id,
    title: detail.title,
    status: detail.status,
    labels: detail.labels,
    description: detail.description,
    acceptanceCriteria: detail.acceptanceCriteria.map((criterion) => ({ index: criterion.index, text: criterion.text, checked: criterion.checked })),
    plan: detail.implementationPlan,
    notes: detail.implementationNotes,
    finalSummary: detail.finalSummary,
    trackerCards: detail.trackerCards,
    trackerAgents: detail.trackerAgents,
    dependencies: detail.dependencies,
    children: await Promise.all(detail.subtasks.filter((child) => !isHidden(child)).map(async (child) => ({ id: child.id, title: child.title, status: child.status, evidence: await childEvidence(project, tracker, child.id) }))),
    evidence: hasRecord || detail.status === "Awaiting acceptance" ? await ticketEvidence(project, detail) : null,
    mockups: await ticketMockups(project, detail.id, detail.implementationPlan),
    pullRequestBodyWarning: (await defaultTemplateApplies(await readProjectConfig(project).catch(() => null)))
      ? bodyWarning(detail.status, pullRequestUrl(detail.implementationNotes, detail.finalSummary), detail.implementationNotes)
      : null,
    pause: pausing.pause,
    pausable: pausing.pausable,
    compactOwner:
      owner !== null && offersCompact({ parent: detail.parentTaskId, owner: { status: owner.status, contextUsedTokens: owner.lastUsage?.contextWindowUsedTokens ?? null } }) ? owner.id : null,
    specChangeable: offersSpecChange({ status: detail.status, parent: detail.parentTaskId, ownerRunning: owner !== null, paused: pausing.pause !== null }),
    closable: closeRoundRefusal(detail.id, { status: detail.status, parent: detail.parentTaskId, round: reopenRound(detail.implementationNotes) }) === null,
    reopenable: reopenRefusal(detail.id, { status: detail.status, parent: detail.parentTaskId, note: "reopen" }) === null,
    relaunchable: offersRelaunch({ status: detail.status, parent: detail.parentTaskId, paused: pausing.pause !== null, ownerRunning: owner !== null && isMidTurn(owner), externalHost: isExternalHostTicket(detail) }),
    previousPlan: detail.implementationPlan === null ? null : await previousPlan(tracker, detail.id, detail.implementationNotes),
    ownerRunning: owner !== null && isMidTurn(owner),
  };
}

function dismissedPath(): string {
  return statePath("suggestions-dismissed.json");
}

async function readDismissed(): Promise<Record<string, string[]>> {
  const raw = await readJsonIfPresent(dismissedPath()).catch(() => null);
  return typeof raw === "object" && raw !== null ? (raw as Record<string, string[]>) : {};
}

/** The manager's suggestions the user has not dismissed, the tickets they name have not outdated and no fixed button repeats. */
export async function readSuggestions(project: string, tickets: readonly { id: string; updatedAt: string | null }[]): Promise<{ label: string; prompt: string }[]> {
  const path = (await projectPaths(project)).suggestions;
  const text = (await readTextIfPresent(path)) ?? "";
  if (text === "") return [];
  const written = await stat(path).catch(() => null);
  if (written === null) return [];
  const dismissed = new Set((await readDismissed())[project] ?? []);
  const kept = parseSuggestions(text).filter((suggestion) => !dismissed.has(suggestionKey(suggestion)));
  return currentSuggestions(withoutFixedActions(kept), written.mtimeMs, tickets);
}

export function dismissSuggestion(project: string, label: string, prompt: string): Promise<void> {
  return serialized("suggestions-dismissed", async () => {
    const all = await readDismissed();
    all[project] = [...new Set([...(all[project] ?? []), suggestionKey({ label, prompt })])].slice(-200);
    await writeJsonAtomically(dismissedPath(), all);
  });
}
