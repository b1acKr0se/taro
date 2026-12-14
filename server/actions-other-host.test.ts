// A button on a ticket whose owner runs on another host is refused with that host named, and changes nothing.
import { hostname } from "node:os";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { otherHostRefusal } from "../shared/external-host";
import type { StoredDecision } from "../shared/state";
import { Actions } from "./actions";
import type { PaseoApi } from "./host-types";
import type { Recovery } from "./recovery";
import type { PluginState } from "./state";
import type { Stats } from "./stats";
import type { Supervisor } from "./supervision";
import { viewTicket } from "./tickets";
import type { TrackerWatch } from "./tracker-watch";

vi.mock("./projects", () => ({ listProjectConfigs: vi.fn(async () => []), projectPaths: async () => ({ tracker: "/tracker" }), requireProjectConfig: vi.fn(async () => { throw new Error("reached the action"); }) }));
vi.mock("./tickets", () => ({
  listTickets: vi.fn(async () => []),
  viewTicket: vi.fn(),
  appendTicketNote: vi.fn(async () => undefined),
  closeTicket: vi.fn(async () => undefined),
  recordChangesRequested: vi.fn(async () => undefined),
  reopenTicket: vi.fn(async () => undefined),
  closeRound: vi.fn(async () => undefined),
  answerTrackerCard: vi.fn(async () => undefined),
  withdrawTrackerCard: vi.fn(async () => undefined),
}));
vi.mock("./host-setting", () => ({ thisHostName: async () => "devbox" }));

const paseo = {} as unknown as PaseoApi;
let actions: Actions;
let stored: StoredDecision[] = [];

function owned(host: string) {
  vi.mocked(viewTicket).mockResolvedValue({ title: "Demo", status: "Awaiting acceptance", implementationNotes: `EXECUTION 2026-01-01T00:00Z — host: ${host}`, finalSummary: null, labels: [] } as never);
}

beforeEach(() => {
  vi.clearAllMocks();
  stored = [];
  const state = { decision: async (key: string) => stored.find((decision) => decision.key === key) ?? null } as unknown as PluginState;
  actions = new Actions(state, {} as Supervisor, {} as TrackerWatch, {} as Stats, {} as Recovery);
});

const buttons: [string, () => Promise<unknown>][] = [
  ["accept", () => actions.accept(paseo, "demo", "DM-1")],
  ["request-changes", () => actions.requestChanges(paseo, "demo", "DM-1", "more")],
  ["change-spec", () => actions.changeQueuedSpec(paseo, "demo", "DM-1", "more")],
  ["reopen", () => actions.reopenTicket(paseo, "demo", "DM-1", "again")],
  ["close-round", () => actions.closeRound(paseo, "demo", "DM-1")],
  ["pause", () => actions.pause(paseo, "demo", "DM-1")],
  ["decision answer (tracker card)", () => actions.answerDecision(paseo, "tracker:demo/DM-1:c1", "Yes", "")],
  ["decision dismiss (tracker card)", () => actions.dismissDecision(paseo, "tracker:demo/DM-1:c1")],
];

describe("a button on a ticket owned by another host", () => {
  it.each(buttons)("refuses %s naming the host, and changes nothing", async (_name, press) => {
    owned("macbook");
    await expect(press()).rejects.toThrow(otherHostRefusal("DM-1", "macbook"));
    const tickets = await import("./tickets");
    expect(tickets.appendTicketNote).not.toHaveBeenCalled();
    expect(tickets.closeTicket).not.toHaveBeenCalled();
    expect(tickets.reopenTicket).not.toHaveBeenCalled();
    expect(tickets.closeRound).not.toHaveBeenCalled();
    expect(tickets.answerTrackerCard).not.toHaveBeenCalled();
    expect(tickets.withdrawTrackerCard).not.toHaveBeenCalled();
  });

  it("refuses an open decision of that ticket's owner", async () => {
    owned("macbook");
    stored = [{ key: "k1", id: "q", project: "demo", ticket: "DM-1", status: "open", options: [] } as unknown as StoredDecision];
    await expect(actions.dismissDecision(paseo, "k1")).rejects.toThrow("This ticket is owned by macbook; use Taro there");
  });

  // Starting a new owner here is how a ticket moves between hosts.
  it.each([
    ["Resume", () => actions.resume(paseo, "demo", "DM-1")],
    ["Relaunch owner", () => actions.relaunchOwner(paseo, "demo", "DM-1")],
  ])("allows %s", async (_name, press) => {
    owned("macbook");
    await expect(press()).rejects.not.toThrow("use Taro there");
  });

  it("gives the exact text", () => {
    expect(otherHostRefusal("TR-12", "macbook")).toBe("This ticket is owned by macbook; use Taro there");
  });

  it.each([["this host's name", "devbox"], ["this host's name in other case", "DevBox"], ["the raw hostname an older record carries", hostname()]])("lets %s through to the action", async (_label, host) => {
    owned(host);
    await expect(actions.closeRound(paseo, "demo", "DM-1")).rejects.not.toThrow("use Taro there");
  });

  it("lets a ticket with no EXECUTION host through", async () => {
    vi.mocked(viewTicket).mockResolvedValue({ title: "Demo", status: "Queued", implementationNotes: null, finalSummary: null, labels: [] } as never);
    await expect(actions.pause(paseo, "demo", "DM-1")).rejects.not.toThrow("use Taro there");
  });

  it("names the host as the cards do, not the raw hostname the record holds", async () => {
    owned("MacBook-Pro.local");
    await expect(actions.accept(paseo, "demo", "DM-1")).rejects.toThrow(otherHostRefusal("DM-1", "macbook-pro"));
  });
});
