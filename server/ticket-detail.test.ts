// TR-068: the Ticket tab lists a parent's children with their status, which the store's view gives (TR-081).
// TR-095: it offers Compact for the ticket's owner under the board's old rule.
// TR-153: it says whether that owner is mid-turn, which holds a delivery's acceptance back.
// TR-229: it offers Reopen on a Done ticket, and Close round on a reopened one not yet delivered.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ticketSections } from "../shared/ticket-summary";
import { projectAgents } from "./agents";
import { loadTicketDetail } from "./board";
import type { PaseoAgent, PaseoApi } from "./host-types";
import { childRecords, listTickets, viewTicket } from "./tickets";

const config = vi.hoisted(() => ({ value: null as { delivery: string; repoPath: string } | null }));
const template = vi.hoisted(() => ({ present: false }));
const described = vi.hoisted(() => ({ value: null as { body: string; commitMessages: string[] } | null }));
// The board writes the live list into the plugin state folder: never the real home's from a test.
vi.mock("./live-list", () => ({ liveListEntry: () => ({}), recordLiveList: async () => false }));
vi.mock("./projects", () => ({ projectPaths: async () => ({ tracker: "/tracker" }), readProjectConfig: async () => config.value }));
vi.mock("./repository-template", () => ({ hasRepositoryTemplate: async () => template.present }));
vi.mock("./pull-request-states", () => ({ createPullRequestStates: () => ({ current: () => "open", description: () => described.value }) }));
vi.mock("./agents", async (original) => ({ ...(await original<typeof import("./agents")>()), projectAgents: vi.fn(async () => []) }));
vi.mock("./tickets", () => ({ listTickets: vi.fn(), viewTicket: vi.fn(), childRecords: vi.fn() }));

type Viewed = Awaited<ReturnType<typeof viewTicket>>;

function parent(subtasks: { id: string; title: string; status: string; labels?: string[] }[], parentTaskId: string | null = null): Viewed {
  return {
    parentTaskId,
    id: "NA-1",
    title: "Notes export",
    status: "In Progress",
    labels: [],
    description: null,
    acceptanceCriteria: [],
    implementationPlan: null,
    implementationNotes: null,
    finalSummary: null,
    dependencies: [],
    subtasks: subtasks.map((child) => ({ labels: [], ...child })),
  } as unknown as Viewed;
}

beforeEach(() => {
  vi.mocked(listTickets).mockReset();
  vi.mocked(viewTicket).mockReset();
  vi.mocked(childRecords).mockReset().mockImplementation(async (_tracker, id) => ({ id, status: "Done", labels: [], stage: "stable", implementationNotes: null }));
  vi.mocked(projectAgents).mockReset().mockResolvedValue([]);
  config.value = null;
  template.present = false;
  described.value = null;
});

describe("loadTicketDetail children", () => {
  it("gives each child its status, without listing the tracker", async () => {
    vi.mocked(viewTicket).mockResolvedValue(parent([{ id: "NA-1.01", title: "Export as CSV", status: "Done" }, { id: "NA-1.02", title: "Export as JSON", status: "In Progress" }]));
    const detail = await loadTicketDetail({} as PaseoApi, "notes", "NA-1");
    expect(detail.children).toEqual([
      { id: "NA-1.01", title: "Export as CSV", status: "Done", evidence: null },
      { id: "NA-1.02", title: "Export as JSON", status: "In Progress", evidence: null },
    ]);
    const children = ticketSections({ ...detail, plan: null }, []).find((section) => section.key === "children");
    expect(children?.summary).toBe("2 children · 1 done");
    expect(listTickets).not.toHaveBeenCalled();
  });

  // TR-187: each child's EVIDENCE comes from its own ticket file, read when the parent loads; the parent holds no copy.
  it("gives each child the EVIDENCE record of its own ticket, null where it has none or cannot be read", async () => {
    vi.mocked(viewTicket).mockResolvedValue(
      parent([
        { id: "NA-1.01", title: "Export as CSV", status: "Done" },
        { id: "NA-1.02", title: "Export as JSON", status: "Done" },
        { id: "NA-1.03", title: "Export as PDF", status: "Done" },
      ]),
    );
    const notes: Record<string, string> = {
      "NA-1.01": "EVIDENCE 2026-10-18T07:16Z\ncheck: npm test (notes-api @5605098) — 82 passing\nreview: independent review, 0 open findings\nscreenshots: none — nothing drawn: API only",
      "NA-1.02": "MILESTONE 2026-10-18T07:00Z — built",
    };
    vi.mocked(childRecords).mockImplementation(async (_tracker, id) => {
      const found = notes[id];
      if (found === undefined) throw new Error(`${id} not found`);
      return { id, status: "Done", labels: [], stage: "stable", implementationNotes: found };
    });
    const detail = await loadTicketDetail({} as PaseoApi, "notes", "NA-1");
    const [csv, json, pdf] = detail.children;
    expect(csv?.evidence).toMatchObject({ checks: [{ command: "npm test (notes-api @5605098)", result: "82 passing" }], review: "independent review, 0 open findings", screenshotsNone: "nothing drawn: API only" });
    expect(json?.evidence).toBeNull();
    expect(pdf?.evidence).toBeNull();
    expect(detail.evidence).toBeNull();
    expect(ticketSections({ ...detail, plan: null }, []).find((section) => section.key === "evidence")?.summary).toBe("1 of 3 children · 1 check");
    // The parent is viewed (and the tracker listed) once; each child is read from its own file.
    expect(viewTicket).toHaveBeenCalledTimes(1);
    expect(vi.mocked(childRecords).mock.calls.map((call) => call[1])).toEqual(["NA-1.01", "NA-1.02", "NA-1.03"]);
  });

  it("has no children for a ticket without any", async () => {
    vi.mocked(viewTicket).mockResolvedValue(parent([]));
    expect((await loadTicketDetail({} as PaseoApi, "notes", "NA-1")).children).toEqual([]);
  });
});

function ownerAgent(status: string, used: number | null, ticket = "NA-1", id = "agent-1", updatedAt = "2026-01-01T12:00:00Z"): PaseoAgent {
  return { id, status, updatedAt, labels: { "taro.ticket": ticket, "taro.role": "owner" }, lastUsage: used === null ? null : { contextWindowUsedTokens: used } } as unknown as PaseoAgent;
}

describe("loadTicketDetail Compact", () => {
  it("names an idle owner past 150k", async () => {
    vi.mocked(viewTicket).mockResolvedValue(parent([]));
    vi.mocked(projectAgents).mockResolvedValue([ownerAgent("idle", 166_000)]);
    expect((await loadTicketDetail({} as PaseoApi, "notes", "NA-1")).compactOwner).toBe("agent-1");
  });

  it("is null for a running owner, a small context, no usage, no owner, a closed owner or another ticket's owner", async () => {
    vi.mocked(viewTicket).mockResolvedValue(parent([]));
    for (const agents of [[ownerAgent("running", 200_000)], [ownerAgent("idle", 150_000)], [ownerAgent("idle", null)], [], [ownerAgent("closed", 200_000)], [ownerAgent("idle", 200_000, "NA-2")]]) {
      vi.mocked(projectAgents).mockResolvedValue(agents);
      expect((await loadTicketDetail({} as PaseoApi, "notes", "NA-1")).compactOwner).toBeNull();
    }
  });

  it("acts on the newest live owner, the one the board shows, not the first listed", async () => {
    vi.mocked(viewTicket).mockResolvedValue(parent([]));
    vi.mocked(projectAgents).mockResolvedValue([ownerAgent("idle", 200_000, "NA-1", "agent-old", "2026-01-01T10:00:00Z"), ownerAgent("idle", 180_000, "NA-1", "agent-new", "2026-01-01T12:00:00Z")]);
    expect((await loadTicketDetail({} as PaseoApi, "notes", "NA-1")).compactOwner).toBe("agent-new");
    vi.mocked(projectAgents).mockResolvedValue([ownerAgent("idle", 200_000, "NA-1", "agent-old", "2026-01-01T10:00:00Z"), ownerAgent("running", 180_000, "NA-1", "agent-new", "2026-01-01T12:00:00Z")]);
    expect((await loadTicketDetail({} as PaseoApi, "notes", "NA-1")).compactOwner).toBeNull();
  });

  it("is null for a child, whose owner is its parent's", async () => {
    vi.mocked(viewTicket).mockResolvedValue(parent([], "NA-0"));
    vi.mocked(projectAgents).mockResolvedValue([ownerAgent("idle", 200_000)]);
    expect((await loadTicketDetail({} as PaseoApi, "notes", "NA-1")).compactOwner).toBeNull();
  });
});

describe("loadTicketDetail ownerRunning", () => {
  it("is true only while the ticket's newest live owner is mid-turn", async () => {
    vi.mocked(viewTicket).mockResolvedValue(parent([]));
    for (const [status, running] of [["running", true], ["initializing", true], ["idle", false], ["error", false], ["closed", false]] as const) {
      vi.mocked(projectAgents).mockResolvedValue([ownerAgent(status, null)]);
      expect((await loadTicketDetail({} as PaseoApi, "notes", "NA-1")).ownerRunning).toBe(running);
    }
    for (const agents of [[], [ownerAgent("running", null, "NA-2")]]) {
      vi.mocked(projectAgents).mockResolvedValue(agents);
      expect((await loadTicketDetail({} as PaseoApi, "notes", "NA-1")).ownerRunning).toBe(false);
    }
  });

  it("is false when the agents cannot be listed", async () => {
    vi.mocked(viewTicket).mockResolvedValue(parent([]));
    vi.mocked(projectAgents).mockRejectedValue(new Error("daemon away"));
    expect((await loadTicketDetail({} as PaseoApi, "notes", "NA-1")).ownerRunning).toBe(false);
  });
});

describe("loadTicketDetail reopenable", () => {
  it("offers Reopen on a Done top-level ticket only (TR-229), never beside Relaunch owner", async () => {
    for (const [status, parentTaskId, reopenable] of [["Done", null, true], ["Done", "NA-0", false], ["Cancelled", null, false], ["In Progress", null, false], ["Queued", null, false]] as const) {
      vi.mocked(viewTicket).mockResolvedValue({ ...parent([], parentTaskId), status } as Viewed);
      const detail = await loadTicketDetail({} as PaseoApi, "notes", "NA-1");
      expect(detail.reopenable).toBe(reopenable);
      if (reopenable) expect(detail.relaunchable).toBe(false);
    }
  });
});

describe("loadTicketDetail closable", () => {
  const REOPENED = 'REOPENED 2026-10-03T10:00Z — user: "verify it on prod"; round 2; past owners: none';
  it("offers Close round on a reopened top-level ticket not yet delivered (TR-229)", async () => {
    const cases = [
      ["In Progress", null, REOPENED, true],
      ["Queued", null, REOPENED, true],
      ["In Progress", null, null, false],
      ["In Progress", "NA-0", REOPENED, false],
      ["Awaiting acceptance", null, REOPENED, false],
      ["Done", null, REOPENED, false],
    ] as const;
    for (const [status, parentTaskId, implementationNotes, closable] of cases) {
      vi.mocked(viewTicket).mockResolvedValue({ ...parent([], parentTaskId), status, implementationNotes } as Viewed);
      expect((await loadTicketDetail({} as PaseoApi, "notes", "NA-1")).closable).toBe(closable);
    }
  });
});

// TR-250: the Ticket tab warns when a default-template pull request has a free-form body; never more than a warning.
describe("loadTicketDetail pullRequestBodyWarning", () => {
  const FREE_FORM = { body: "Pins notes.", commitMessages: ["feat: pin notes"] };
  async function warning(options: { status?: string; notes?: string; delivery?: string; hasTemplate?: boolean; description?: typeof described.value } = {}) {
    config.value = { delivery: options.delivery ?? "pull-request", repoPath: "/repo" };
    template.present = options.hasTemplate ?? false;
    described.value = options.description === undefined ? FREE_FORM : options.description;
    const viewed = parent([]);
    vi.mocked(viewTicket).mockResolvedValue({
      ...viewed,
      status: options.status ?? "Awaiting acceptance",
      implementationNotes: options.notes ?? "EXECUTION 2026-01-01T10:00Z — pr: https://github.com/example/notes-app/pull/7",
    } as unknown as Viewed);
    return (await loadTicketDetail({} as PaseoApi, "notes", "NA-1")).pullRequestBodyWarning;
  }

  it("warns on a body without the template's headings", async () => {
    expect(await warning()).toBe("The pull request description has no What changed, Ticket, Checks, Evidence sections, but the default template applies. Fix the description, or record why the template does not fit.");
  });

  it("stays silent for a good body, an unread one, a repository template, local-only delivery, a waiver or another status", async () => {
    expect(await warning({ description: { body: "x\n## What changed\n## Ticket\n## Checks\n## Evidence", commitMessages: [] } })).toBeNull();
    expect(await warning({ description: null })).toBeNull();
    expect(await warning({ hasTemplate: true })).toBeNull();
    expect(await warning({ delivery: "local-only" })).toBeNull();
    expect(await warning({ notes: "EXECUTION 2026-01-01T10:00Z — pr: https://github.com/example/notes-app/pull/7\n\nPR-TEMPLATE 2026-01-01T10:05Z — the repository asks for a changelog body" })).toBeNull();
    expect(await warning({ status: "In Progress" })).toBeNull();
  });

  it("is silent when the project cannot be read", async () => {
    config.value = null;
    vi.mocked(viewTicket).mockResolvedValue(parent([]));
    expect((await loadTicketDetail({} as PaseoApi, "notes", "NA-1")).pullRequestBodyWarning).toBeNull();
  });
});
