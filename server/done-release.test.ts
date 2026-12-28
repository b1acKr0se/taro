// TR-024: a Done ticket releases its owner even when the owner is mid-turn as Done lands, or the
// transition to Done was missed (a reload, a commit that arrives with the status already Done).
// TR-329: the manager hears of the Done first, and no workspace archive holds anything up.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Actions } from "./actions";
import { fetchLiveAgent, listTaroAgents, projectAgents, projectArchivedAgents } from "./agents";
import type { PaseoAgent, PaseoApi } from "./host-types";
import type { Recovery } from "./recovery";
import type { PluginState } from "./state";
import type { Stats } from "./stats";
import type { Supervisor } from "./supervision";
import { listTickets } from "./tickets";
import type { TrackerWatch } from "./tracker-watch";

vi.mock("./agents", async (original) => ({
  ...(await original<typeof import("./agents")>()),
  fetchLiveAgent: vi.fn(async () => null),
  projectAgents: vi.fn(),
  projectArchivedAgents: vi.fn(async () => []),
  listTaroAgents: vi.fn(),
}));
vi.mock("./projects", () => ({
  listProjectConfigs: async () => [{ project: "demo" }],
  projectPaths: async () => ({ tracker: "/tracker" }),
  requireProjectConfig: async () => ({ project: "demo", managerAgentId: "manager", managerWorkspaceId: "ws-manager" }),
}));
vi.mock("./tickets", () => ({ listTickets: vi.fn(), viewTicket: async () => ({ dependencies: [] }), appendTicketNote: vi.fn() }));

const ticket = (id: string, status: string) => ({ id, title: id, status, labels: [], parentTaskId: null, acceptanceCriteriaCompleted: 0, acceptanceCriteriaCount: 0, createdAt: null, updatedAt: null, priority: null, dependencies: [] });
const agent = (id: string, ticketId: string, role: string, workspaceId: string, status = "idle") =>
  ({ id, status, workspaceId, labels: { "taro.project": "demo", "taro.role": role, "taro.ticket": ticketId }, lastUsage: null }) as unknown as PaseoAgent;

let live: PaseoAgent[];
/** Agents in Paseo without Taro's labels, such as the user's own. */
let others: PaseoAgent[];
let archivedAgents: string[];
let archivedWorkspaces: string[];
let paseo: PaseoApi;
let actions: Actions;
/** The live manager, or null when none is. */
let manager: PaseoAgent | null;
/** What happened, in order: each message to the manager (`told: <first line>`) and each archive. */
let events: string[];
let tell: (text: string) => Promise<void>;

beforeEach(() => {
  live = [];
  others = [];
  archivedAgents = [];
  archivedWorkspaces = [];
  events = [];
  manager = { id: "manager", status: "idle", workspaceId: "ws-manager", labels: { "taro.project": "demo", "taro.role": "manager" } } as unknown as PaseoAgent;
  tell = async (text) => void events.push(`told: ${text.split("\n")[0]}`);
  vi.mocked(projectAgents).mockImplementation(async () => [...live]);
  vi.mocked(projectArchivedAgents).mockImplementation(async () => []);
  vi.mocked(listTaroAgents).mockImplementation(async () => [...live, ...others]);
  vi.mocked(fetchLiveAgent).mockImplementation(async (_paseo, id) => (id === "manager" ? manager : live.find((candidate) => candidate.id === id) ?? null));
  paseo = {
    agents: {
      ref: (id: string) => ({
        archive: async () => {
          archivedAgents.push(id);
          events.push(`archived agent ${id}`);
          live = live.filter((candidate) => candidate.id !== id);
        },
      }),
    },
    workspaces: {
      archive: async (id: string) => {
        archivedWorkspaces.push(id);
        events.push(`archived workspace ${id}`);
      },
    },
  } as unknown as PaseoApi;
  const state = {
    forgetAgent: async () => undefined,
    updateDecisions: async () => undefined,
    ticketStatuses: async () => null,
    saveTicketStatuses: async () => undefined,
    // What the minute check reads.
    allDecisions: async () => [],
    queueLadder: async () => null,
    saveQueueLadder: async () => undefined,
  } as unknown as PluginState;
  const stats = { transition: async () => undefined, agentUsage: async () => undefined, recordedStatuses: async () => null } as unknown as Stats;
  const recovery = {
    tellManagerWhenHeadroom: async (_paseo: PaseoApi, _project: string, _managerId: string, text: string, onSent?: () => void) => {
      await tell(text);
      onSent?.();
    },
  } as unknown as Recovery;
  actions = new Actions(state, {} as Supervisor, {} as TrackerWatch, stats, recovery);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Workspace archives Paseo has not answered yet; `finish` answers the one it is waited on for. */
function pendingWorkspaceArchive(): { finish: () => Promise<void> } {
  const pending: (() => void)[] = [];
  paseo.workspaces.archive = ((id: string) =>
    new Promise<void>((resolve) => {
      pending.push(() => {
        archivedWorkspaces.push(id);
        resolve();
      });
    })) as unknown as PaseoApi["workspaces"]["archive"];
  return {
    finish: async () => {
      await vi.waitFor(() => expect(pending).toHaveLength(1));
      pending.pop()?.();
    },
  };
}

describe("Done releases the ticket's agents", () => {
  it("archives an owner that was mid-turn when Done landed, once its turn ends", async () => {
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "In Progress")]);
    await actions.primeStatuses();
    live = [agent("owner", "DM-1", "owner", "ws-1", "running")];
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "Done")]);
    await actions.onTrackerChanged(paseo, "demo");
    expect(archivedAgents).toEqual([]);

    live = [agent("owner", "DM-1", "owner", "ws-1", "idle")];
    await actions.onAgentTurnEnded(paseo, "owner");
    await actions.workspaceArchivesEnded("demo");
    expect(archivedAgents).toEqual(["owner"]);
    expect(archivedWorkspaces).toEqual(["ws-1"]);
  });

  it("archives an idle owner of a ticket that was already Done when first seen", async () => {
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "Done"), ticket("DM-2", "In Progress")]);
    await actions.primeStatuses();
    live = [agent("owner", "DM-1", "owner", "ws-1"), agent("other", "DM-2", "owner", "ws-2")];
    await actions.onTrackerChanged(paseo, "demo");
    await actions.workspaceArchivesEnded("demo");
    expect(archivedAgents).toEqual(["owner"]);
    expect(archivedWorkspaces).toEqual(["ws-1"]);
  });

  it("releases leftovers once after a start", async () => {
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "Done")]);
    live = [agent("owner", "DM-1", "owner", "ws-1")];
    await actions.catchUpAfterStart(paseo);
    expect(archivedAgents).toEqual(["owner"]);
  });

  it("archives an agent once although Paseo still lists it for a moment after archiving", async () => {
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "Done")]);
    await actions.primeStatuses();
    const owner = agent("owner", "DM-1", "owner", "ws-1");
    vi.mocked(projectAgents).mockImplementation(async () => [owner]);
    vi.mocked(fetchLiveAgent).mockImplementation(async () => owner);
    await Promise.all([actions.onTrackerChanged(paseo, "demo"), actions.onAgentTurnEnded(paseo, "owner")]);
    await actions.workspaceArchivesEnded("demo");
    expect(archivedAgents).toEqual(["owner"]);
    expect(archivedWorkspaces).toEqual(["ws-1"]);
  });

  it("counts only real archives, keeps the workspace of a failed one and tries again on the next release", async () => {
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "Done")]);
    await actions.primeStatuses();
    live = [agent("owner", "DM-1", "owner", "ws-1")];
    let failures = 1;
    const archive = paseo.agents.ref("owner").archive;
    paseo.agents.ref = (() => ({ archive: async () => (failures-- > 0 ? Promise.reject(new Error("busy")) : archive()) })) as unknown as PaseoApi["agents"]["ref"];
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    await actions.onTrackerChanged(paseo, "demo");
    await actions.workspaceArchivesEnded("demo");
    expect(archivedAgents).toEqual([]);
    expect(archivedWorkspaces).toEqual([]);
    expect(log).toHaveBeenLastCalledWith(expect.stringContaining("archived 0 agents and 0 workspaces; 1 failed to archive, retried on the next release; kept 1 workspaces"));
    await actions.onAgentTurnEnded(paseo, "owner");
    await actions.workspaceArchivesEnded("demo");
    expect(archivedAgents).toEqual(["owner"]);
    expect(archivedWorkspaces).toEqual(["ws-1"]);
    expect(log).toHaveBeenLastCalledWith("[taro] demo: DM-1: archived 1 agents and 1 workspaces; 0 mid-turn, archived when their turn ends");
    log.mockRestore();
  });

  it("keeps a workspace where an agent without Taro's labels still lives", async () => {
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "Done")]);
    await actions.primeStatuses();
    live = [agent("owner", "DM-1", "owner", "ws-1")];
    others = [{ id: "mine", status: "idle", workspaceId: "ws-1", labels: {} } as unknown as PaseoAgent];
    await actions.onTrackerChanged(paseo, "demo");
    await actions.workspaceArchivesEnded("demo");
    expect(archivedAgents).toEqual(["owner"]);
    expect(archivedWorkspaces).toEqual([]);
  });

  it("keeps the workspaces when Paseo cannot list its agents", async () => {
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "Done")]);
    await actions.primeStatuses();
    live = [agent("owner", "DM-1", "owner", "ws-1")];
    vi.mocked(listTaroAgents).mockRejectedValue(new Error("offline"));
    await actions.onTrackerChanged(paseo, "demo");
    await actions.workspaceArchivesEnded("demo");
    expect(archivedAgents).toEqual(["owner"]);
    expect(archivedWorkspaces).toEqual([]);
  });

  it("leaves an agent alone at its turn end while its ticket is open", async () => {
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "In Progress")]);
    await actions.primeStatuses();
    live = [agent("owner", "DM-1", "owner", "ws-1")];
    await actions.onAgentTurnEnded(paseo, "owner");
    expect(archivedAgents).toEqual([]);
  });
});

describe("a Done reaches the manager whatever Paseo's archiving does (TR-329)", () => {
  const start = async (...tickets: ReturnType<typeof ticket>[]) => {
    vi.mocked(listTickets).mockResolvedValue(tickets);
    await actions.primeStatuses();
  };

  it("tells the manager before it archives anything", async () => {
    await start(ticket("DM-1", "Awaiting acceptance"));
    live = [agent("owner", "DM-1", "owner", "ws-1")];
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "Done")]);
    await actions.onTrackerChanged(paseo, "demo");
    await actions.workspaceArchivesEnded("demo");
    expect(events).toEqual(["told: DM-1 is Done. Merge: no ACCEPTANCE record.", "archived agent owner", "archived workspace ws-1"]);
  });

  it("tells the manager and ends the pass while Paseo never answers the workspace archive", async () => {
    await start(ticket("DM-1", "Awaiting acceptance"), ticket("DM-2", "Awaiting acceptance"));
    live = [agent("owner", "DM-1", "owner", "ws-1"), agent("second", "DM-2", "owner", "ws-2")];
    const archive = pendingWorkspaceArchive();
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "Done"), ticket("DM-2", "Awaiting acceptance")]);
    await actions.onTrackerChanged(paseo, "demo");
    expect(events).toEqual(["told: DM-1 is Done. Merge: no ACCEPTANCE record.", "archived agent owner"]);

    // The stuck archive holds up neither the next Done of the project nor the minute check of every project.
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "Done"), ticket("DM-2", "Done")]);
    await actions.onTrackerChanged(paseo, "demo");
    expect(events.slice(2)).toEqual(["told: DM-2 is Done. Merge: no ACCEPTANCE record.", "archived agent second"]);
    await actions.checkQueues(paseo);
    expect(archivedWorkspaces).toEqual([]);

    // One at a time: the second workspace follows once Paseo answered for the first.
    await archive.finish();
    expect(archivedWorkspaces).toEqual(["ws-1"]);
    await archive.finish();
    await actions.workspaceArchivesEnded("demo");
    expect(archivedWorkspaces).toEqual(["ws-1", "ws-2"]);
  });

  it("tells the manager although an agent's archive failed", async () => {
    await start(ticket("DM-1", "Awaiting acceptance"));
    live = [agent("owner", "DM-1", "owner", "ws-1")];
    paseo.agents.ref = (() => ({ archive: async () => Promise.reject(new Error("busy")) })) as unknown as PaseoApi["agents"]["ref"];
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "Done")]);
    await actions.onTrackerChanged(paseo, "demo");
    expect(events).toEqual(["told: DM-1 is Done. Merge: no ACCEPTANCE record."]);
  });

  it("sends a wake-up Paseo refused at the next minute check, with no tracker change, and logs each failure with its ticket", async () => {
    await start(ticket("DM-1", "Awaiting acceptance"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const send = tell;
    let refusals = 2;
    tell = async (text) => (refusals-- > 0 ? Promise.reject(new Error("daemon busy")) : send(text));
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "Done")]);
    await expect(actions.onTrackerChanged(paseo, "demo")).rejects.toThrow("daemon busy");
    expect(events).toEqual([]);
    await actions.checkQueues(paseo);
    expect(events).toEqual([]);
    expect(warn.mock.calls.map(([line]) => line)).toEqual(Array(2).fill("[taro] demo: the manager was not told DM-1 is Done: daemon busy; tried again every minute"));

    await actions.checkQueues(paseo);
    expect(events).toEqual(["told: DM-1 is Done. Merge: no ACCEPTANCE record."]);
    // Once it went out, the minute check repeats nothing.
    await actions.checkQueues(paseo);
    expect(events).toHaveLength(1);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("sends a wake-up that found no live manager at the minute check after one is live", async () => {
    await start(ticket("DM-1", "Awaiting acceptance"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const replacement = manager;
    manager = null;
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "Done")]);
    await actions.onTrackerChanged(paseo, "demo");
    expect(events).toEqual([]);
    expect(warn).toHaveBeenLastCalledWith("[taro] demo: the manager was not told DM-1 is Done: no manager is live; tried again every minute");

    manager = replacement;
    await actions.checkQueues(paseo);
    expect(events).toEqual(["told: DM-1 is Done. Merge: no ACCEPTANCE record."]);
  });

  it("logs a slow workspace archive with its duration", async () => {
    await start(ticket("DM-1", "Awaiting acceptance"));
    live = [agent("owner", "DM-1", "owner", "ws-1")];
    const archive = pendingWorkspaceArchive();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.useFakeTimers();
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "Done")]);
    await actions.onTrackerChanged(paseo, "demo");
    expect(log).toHaveBeenLastCalledWith("[taro] demo: told the manager DM-1 is Done");
    await vi.advanceTimersByTimeAsync(90_000);
    await archive.finish();
    await actions.workspaceArchivesEnded("demo");
    expect(warn).toHaveBeenLastCalledWith("[taro] demo: Paseo took 90 s to archive workspace ws-1; nothing waited on it");
    expect(log).toHaveBeenLastCalledWith("[taro] demo: DM-1: archived 1 agents and 1 workspaces; 0 mid-turn, archived when their turn ends");
  });

  it("stops waiting for a workspace archive after ten minutes, and tries it once more with the next release", async () => {
    await start(ticket("DM-1", "Awaiting acceptance"), ticket("DM-2", "Awaiting acceptance"));
    live = [agent("owner", "DM-1", "owner", "ws-1"), agent("second", "DM-2", "owner", "ws-2")];
    pendingWorkspaceArchive();
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.useFakeTimers();
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "Done"), ticket("DM-2", "Awaiting acceptance")]);
    await actions.onTrackerChanged(paseo, "demo");
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    await actions.workspaceArchivesEnded("demo");
    expect(error).toHaveBeenLastCalledWith("[taro] demo: Paseo has not answered the archive of workspace ws-1 for 600 s; no longer waiting (Paseo may still finish it), tried once more after the next release");
    expect(log).toHaveBeenLastCalledWith("[taro] demo: DM-1: archived 1 agents and 0 workspaces; 0 mid-turn, archived when their turn ends");

    // Paseo answers again: the next release archives its own workspace and the one left behind.
    paseo.workspaces.archive = (async (id: string) => void archivedWorkspaces.push(id)) as unknown as PaseoApi["workspaces"]["archive"];
    vi.mocked(listTickets).mockResolvedValue([ticket("DM-1", "Done"), ticket("DM-2", "Done")]);
    await actions.onTrackerChanged(paseo, "demo");
    await actions.workspaceArchivesEnded("demo");
    expect(archivedWorkspaces).toEqual(["ws-1", "ws-2"]);
    expect(log).toHaveBeenLastCalledWith("[taro] demo: DM-2: archived 1 agents and 1 workspaces; 0 mid-turn, archived when their turn ends");
  });
});
