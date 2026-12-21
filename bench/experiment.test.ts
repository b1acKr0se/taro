import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { launchSettings } from "./launch.ts";
import { applyVariant } from "./variants.ts";
import { remainingBudget, pilotSchedule } from "./pilot-plan.ts";
import { parseUsage, totalSpend } from "./usage.ts";

describe("benchmark execution contract", () => {
  it("selects provider-specific modes and rejects unsupported providers", () => {
    expect(launchSettings("codex/gpt-6-astra", "medium").mode).toBe("full-access");
    expect(launchSettings("claude/claude-sonnet-5-5", "medium").mode).toBe("bypassPermissions");
    expect(() => launchSettings("unknown/model", "medium")).toThrow(/unsupported/);
  });

  it("reserves a whole run, includes smoke spend, and refuses unknown accounting", () => {
    expect(remainingBudget([1, 2], 6, 3)).toEqual({ allowed: true, spent: 3 });
    expect(remainingBudget([1, 2.01], 6, 3).allowed).toBe(false);
    expect(remainingBudget([1, null], 60, 3).allowed).toBe(false);
    expect(() => remainingBudget([], Number.NaN, 3)).toThrow();
  });

  it("interleaves matched pairs and keeps all 36 cells unique", () => {
    const schedule = pilotSchedule();
    expect(schedule).toHaveLength(36);
    expect(new Set(schedule.map((run) => run.id)).size).toBe(36);
    for (let index = 0; index < schedule.length; index += 2) {
      const first = schedule[index]!;
      const second = schedule[index + 1]!;
      expect([first.variant, second.variant].sort()).toEqual(["current", "lean"]);
      expect(first.model).toBe(second.model);
      expect(first.task).toBe(second.task);
      expect(first.repeat).toBe(second.repeat);
    }
  });
});

describe("usage is evidence, not a default zero", () => {
  const response = (id: string, output: number) => JSON.stringify({ type: "assistant", message: { id, usage: { input_tokens: 100, cache_creation_input_tokens: 10, cache_read_input_tokens: 20, output_tokens: output } } });
  it("deduplicates streamed message parts and separates aggregate from peak", () => {
    const measured = parseUsage([response("one", 2), response("one", 8), response("two", 5), '{"type":"cost-state","totalCostUSD":0.4}'].join("\n"));
    expect(measured.tokens).toEqual({ input: 200, output: 13, cacheRead: 40, cacheWrite: 20, peakContext: 130, requests: 2 });
    expect(measured.costUsd).toBe(0.4);
  });
  it("retains missing or incomplete usage and explicit zero", () => {
    expect(parseUsage("").costUsd).toBeNull();
    expect(parseUsage(response("one", 2)).costUsd).toBeNull();
    expect(parseUsage('{"type":"cost-state","totalCostUSD":0}').costUsd).toBe(0);
    expect(totalSpend([0.2, null])).toBeNull();
    expect(totalSpend([0.2, 0])).toBe(0.2);
    expect(parseUsage('{"type":"assistant","message":{"id":"x","usage":{"input_tokens":10}}}').tokens).toBeNull();
  });
});

describe("instruction overlay isolation", () => {
  it("only replaces named pages in a throwaway copy and saves the actual text", () => {
    const scratch = mkdtempSync(join(tmpdir(), "taro-bench-variant."));
    try {
      mkdirSync(join(scratch, "skill", "roles"), { recursive: true });
      mkdirSync(join(scratch, "templates"), { recursive: true });
      writeFileSync(join(scratch, "skill", "roles", "owner.md"), "original owner");
      writeFileSync(join(scratch, "templates", "message.md"), "unchanged phase");
      const current = applyVariant(scratch, "current");
      expect(current.pages["skill/roles/owner.md"]?.text).toBe("original owner");
      const lean = applyVariant(scratch, "lean", { "skill/roles/owner.md": "lean owner" });
      expect(lean.pages["skill/roles/owner.md"]?.text).toBe("lean owner");
      expect(readFileSync(join(scratch, "templates", "message.md"), "utf8")).toBe("unchanged phase");
      expect(lean.digest).not.toBe(current.digest);
      expect(() => applyVariant(scratch, "lean", { "../outside.md": "bad" })).toThrow();
      expect(() => applyVariant(scratch, "lean", { "server/unsafe.ts": "bad" })).toThrow();
      expect(() => applyVariant(process.cwd(), "current")).toThrow();
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });
});

// The same agent can appear in both sources; the decider appears only in the native ledger.
import { accounting, telemetryExpired } from "./accounting.ts";
import { completedAttempt } from "./pilot.ts";
import type { AgentUsage } from "./usage.ts";
import { createUsageLedger } from "./usage.ts";
import type { TicketStatsLike } from "./score.ts";
const agentUsage = (agentId: string, costUsd: number | null): AgentUsage => ({ agentId, provider: "claude", sessionId: "session", role: agentId, costUsd, tokens: null, instructionPaths: [] });
const stats: TicketStatsLike = { agents: { owner: { agentId: "owner", role: "owner", model: null, turns: 1, activeMs: 50, costUsd: 2, contextTokens: null } }, transitions: [], decisions: 0, nudges: 0, recoveries: 0 };

describe("accounting across agent lifecycles", () => {
  it("counts each owner/helper/decider once, and does not certify stale stats as final spend", () => {
    expect(accounting([agentUsage("owner", 1), agentUsage("decider", 0.4)], stats, ["owner"], false)).toEqual({ costUsd: 2.4, observedUsd: 2.4, missing: [] });
    expect(accounting([agentUsage("owner", null), agentUsage("decider", 0.4)], stats, ["owner"], true)).toEqual({ costUsd: null, observedUsd: 0.4, missing: ["owner"] });
    expect(accounting([], null, ["lost launch"], true).costUsd).toBeNull();
    expect(accounting([], null, [], true).costUsd).toBe(0);
  });
  it("expires missing telemetry and clears the grace timer after an explicit zero reading", () => {
    const since = new Map<string, number>();
    expect(telemetryExpired(["a"], since, 0)).toBe(false);
    expect(telemetryExpired(["a"], since, 120000)).toBe(true);
    expect(telemetryExpired([], since, 120001)).toBe(false);
    expect(telemetryExpired(["a"], since, 120002)).toBe(false);
  });
  it("invalidates a previous cost total when a session resumes", () => {
    expect(parseUsage('{"type":"cost-state","totalCostUSD":0.4}\n{"type":"assistant","message":{"id":"next","usage":{"input_tokens":1,"output_tokens":1}}}').costUsd).toBeNull();
  });
  it("retains native identity after deletion, and reports unsupported providers as unknown", async () => {
    const home = mkdtempSync(join(tmpdir(), "taro-bench-ledger."));
    try {
      mkdirSync(join(home, "agents", "project"), { recursive: true });
      const path = join(home, "agents", "project", "agent.json");
      writeFileSync(path, JSON.stringify({ id: "agent", provider: "codex", cwd: "/tmp/notes-app", persistence: { sessionId: "session" }, labels: { "taro.role": "owner" } }));
      const ledger = createUsageLedger(home);
      ledger.capture();
      rmSync(path);
      ledger.capture();
      expect(await ledger.read()).toEqual([{ agentId: "agent", provider: "codex", sessionId: "session", role: "owner", costUsd: null, observedUsd: null, tokens: null, instructionPaths: [] }]);
    } finally { rmSync(home, { recursive: true, force: true }); }
  });
  it("keeps spend and cleanup availability separate", () => {
    const directory = mkdtempSync(join(tmpdir(), "taro-bench-resume."));
    try {
      expect(completedAttempt(directory).costUsd).toBeNull();
      writeFileSync(join(directory, "result.json"), JSON.stringify({ costUsd: 0.5, accounting: { complete: true } }));
      expect(completedAttempt(directory)).toMatchObject({ costUsd: 0.5, cleaned: false });
      writeFileSync(join(directory, "cleanup.json"), JSON.stringify({ leftoverProcesses: ["pid"] }));
      expect(completedAttempt(directory)).toMatchObject({ costUsd: 0.5, cleaned: false });
      writeFileSync(join(directory, "cleanup.json"), JSON.stringify({ leftoverProcesses: [] }));
      expect(completedAttempt(directory).costUsd).toBe(0.5);
    } finally { rmSync(directory, { recursive: true, force: true }); }
  });
});

import { hostname } from "node:os";
import { ownerExecutionRecord } from "./launch.ts";
import { executionMachine } from "../shared/execution.ts";
import { sameHost } from "../shared/host-name.ts";
it("writes an execution host the plugin's acceptance gate recognizes as local", () => {
  const note = ownerExecutionRecord({ ownerId: "owner", model: "claude/claude-haiku-5-5", workspaceId: "workspace", cwd: "/tmp/notes-app", branch: "taro/na-1" }, new Date("2026-01-01T00:00:00Z"));
  expect(sameHost(executionMachine(note) ?? "", "named-host", hostname())).toBe(true);
});
