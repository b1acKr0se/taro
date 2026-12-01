// TR-277: `taro ticket hide|unhide`, the list filter and the board leaving a hidden ticket off.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { serializeTicket, type Ticket } from "../shared/ticket-format";
import { invalidateBoards, loadBoard, loadTicketDetail } from "./board";
import type { PaseoApi } from "./host-types";
import type { PluginState } from "./state";
import { main } from "./taro-cli.ts";

const paths = vi.hoisted(() => ({ tracker: "" }));
vi.mock("./agents", () => ({ projectAgents: async () => [], projectArchivedAgents: async () => [] }));
vi.mock("./projects", () => ({ projectPaths: async () => ({ tracker: paths.tracker, suggestions: "/nonexistent/taro-suggestions.md" }), readProjectConfig: async () => null }));
vi.mock("./headroom", () => ({ readHeadroom: async () => null }));

const state = { allDecisions: async () => [], allAgents: async () => ({}) } as unknown as PluginState;

function ticket(id: string, overrides: Partial<Ticket> = {}): Ticket {
  return {
    id,
    title: `Title of ${id}`,
    status: "Queued",
    priority: null,
    labels: [],
    parent: null,
    dependsOn: [],
    created: "2026-10-14T15:46:00Z",
    updated: "2026-10-14T15:46:00Z",
    description: "",
    plan: "",
    criteria: [],
    notes: "",
    finalSummary: "",
    extra: {},
    ...overrides,
  };
}

function write(value: Ticket): void {
  writeFileSync(join(paths.tracker, "tickets", `${value.id}.md`), serializeTicket(value));
}

async function taro(...args: string[]) {
  let stdout = "";
  let stderr = "";
  const code = await main(["ticket", ...args, "--tracker", paths.tracker], { stdout: (text) => void (stdout += text), stderr: (text) => void (stderr += text), env: {} });
  return { code, stdout, stderr };
}

const fileOf = (id: string) => readFileSync(join(paths.tracker, "tickets", `${id}.md`), "utf8");

beforeEach(() => {
  paths.tracker = mkdtempSync(join(tmpdir(), "taro-hide-"));
  mkdirSync(join(paths.tracker, "tickets"));
  write(ticket("NA-001", { status: "Queued" }));
  write(ticket("NA-001.1", { status: "Cancelled", parent: "NA-001" }));
  write(ticket("NA-002", { status: "Cancelled" }));
});

afterEach(() => {
  rmSync(paths.tracker, { recursive: true, force: true });
});

describe("taro ticket hide and unhide", () => {
  it("adds and removes the hidden label, keeping the file", async () => {
    expect(await taro("hide", "NA-001.1")).toMatchObject({ code: 0, stdout: "Hid NA-001.1\n" });
    expect(fileOf("NA-001.1")).toContain('"hidden"');
    expect(await taro("unhide", "NA-001.1")).toMatchObject({ code: 0, stdout: "Unhid NA-001.1\n" });
    expect(fileOf("NA-001.1")).not.toContain('"hidden"');
  });

  it("says so and changes nothing when already hidden or not hidden", async () => {
    expect((await taro("unhide", "NA-002")).stdout).toBe("NA-002 is not hidden.\n");
    await taro("hide", "NA-002");
    const before = fileOf("NA-002");
    expect((await taro("hide", "NA-002")).stdout).toBe("NA-002 is already hidden.\n");
    expect(fileOf("NA-002")).toBe(before);
  });

  it("refuses a ticket that is not Cancelled, one with a visible child and one depended on, leaving the file as it was", async () => {
    write(ticket("NA-003", { status: "Cancelled", dependsOn: [] }));
    write(ticket("NA-004", { status: "Queued", dependsOn: ["NA-003"] }));
    write(ticket("NA-005", { status: "Cancelled" }));
    write(ticket("NA-005.1", { status: "Cancelled", parent: "NA-005" }));
    for (const [id, reason] of [["NA-001", /is Queued/], ["NA-003", /depended on by NA-004/], ["NA-005", /children showing \(NA-005\.1\)/]] as const) {
      const before = fileOf(id);
      const result = await taro("hide", id);
      expect(result.code).not.toBe(0);
      expect(result.stderr).toMatch(reason);
      expect(fileOf(id)).toBe(before);
    }
  });

  it("list and search leave a hidden ticket out unless --hidden or its label is asked for", async () => {
    await taro("hide", "NA-002");
    expect((await taro("list", "--json")).stdout).not.toContain("NA-002");
    expect((await taro("list", "--json", "--hidden")).stdout).toContain("NA-002");
    expect((await taro("list", "--json", "-l", "hidden")).stdout).toContain("NA-002");
    expect((await taro("search", "NA-002", "--json")).stdout).not.toContain('"NA-002"');
    expect((await taro("search", "NA-002", "--json", "--hidden")).stdout).toContain('"NA-002"');
    expect((await taro("view", "NA-002", "--plain")).stdout).toContain("NA-002");
  });
});

describe("a hidden ticket that changes", () => {
  it("shows again once it leaves Cancelled (F1)", async () => {
    await taro("hide", "NA-002");
    await taro("edit", "NA-002", "-s", "Queued");
    expect((await taro("list", "--json")).stdout).toContain("NA-002");
  });

  it("takes no new child or dependent until unhidden (F2, F4)", async () => {
    await taro("hide", "NA-002");
    for (const args of [["create", "Late child", "-p", "NA-002"], ["create", "Late", "--dep", "NA-002"], ["edit", "NA-001", "--dep", "NA-002"]]) {
      const result = await taro(...args);
      expect(result.code).not.toBe(0);
      expect(result.stderr).toMatch(/NA-002 is hidden: unhide it first/);
    }
    await taro("unhide", "NA-002");
    expect((await taro("edit", "NA-001", "--dep", "NA-002")).code).toBe(0);
  });
});

describe("the board with a hidden ticket", () => {
  const board = async () => {
    invalidateBoards();
    return loadBoard({} as PaseoApi, state, "notes");
  };

  it("drops a hidden child from the cards and the parent's children, and brings it back on unhide", async () => {
    expect((await board()).cards.map((card) => card.id)).toContain("NA-001.1");
    await taro("hide", "NA-001.1");
    await taro("hide", "NA-002");
    const hidden = await board();
    expect(hidden.cards.map((card) => card.id)).toEqual(["NA-001"]);
    expect((await loadTicketDetail({} as PaseoApi, "notes", "NA-001")).children).toEqual([]);
    await taro("unhide", "NA-001.1");
    expect((await board()).cards.map((card) => card.id)).toContain("NA-001.1");
    expect((await loadTicketDetail({} as PaseoApi, "notes", "NA-001")).children.map((child) => child.id)).toEqual(["NA-001.1"]);
  });

  it("still counts a hidden Cancelled dependency against a queued ticket (F2)", async () => {
    // Written straight to the file: the commands now refuse a dependency on a hidden ticket.
    write(ticket("NA-003", { status: "Queued", dependsOn: ["NA-002"] }));
    const waits = (cards: Awaited<ReturnType<typeof board>>["cards"]) => JSON.stringify(cards.find((card) => card.id === "NA-003"));
    const before = waits((await board()).cards);
    write(ticket("NA-002", { status: "Cancelled", labels: ["hidden"] }));
    expect(waits((await board()).cards)).toBe(before);
  });
});
