import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { completedAttempt, executePilot } from "./pilot.ts";
import type { ResultFile } from "./report.ts";
import type { run } from "./process.ts";
import { runLifecycle } from "./lifecycle.ts";
import { accounting } from "./accounting.ts";
import { parseUsage } from "./usage.ts";

let directory: string;
beforeEach(() => { directory = mkdtempSync(join(tmpdir(), "taro-bench-pilot-test.")); });
afterEach(() => rmSync(directory, { recursive: true, force: true }));
const json = (name: string) => JSON.parse(readFileSync(join(directory, name), "utf8"));

function runtime() {
  const state = { sha: "a", dirty: "", launches: 0, outcome: "done" as ResultFile["stop"], cost: 1 as number | null, cleanup: true, crash: false, afterLaunch: () => {} };
  const runner: typeof run = async (command, args) => {
    const ok = (stdout = "") => ({ code: 0, stdout, stderr: "", timedOut: false });
    if (command === "git") return ok(args.includes("status") ? state.dirty : state.sha);
    expect(args[0]).toMatch(/bench\/run\.ts$/);
    // A crash at this point must leave an unknown attempt, not erase its reservation.
    const pending = json("pilot.json").attempts.at(-1);
    expect(pending.costUsd).toBeNull();
    expect(pending.finished).toBeNull();
    state.launches += 1;
    if (state.crash) throw new Error("child crashed before saving results");
    const out = args[args.indexOf("--out") + 1]!;
    mkdirSync(out, { recursive: true });
    const result: ResultFile = {
      task: args[args.indexOf("--task") + 1]!, arm: { checkout: "/tmp/notes-app", sha: state.sha, variant: args[args.indexOf("--variant") + 1]! },
      models: { owner: args[args.indexOf("--owner-model") + 1]!, subagents: [] }, stop: state.outcome, wallMs: 1, costUsd: state.cost,
      accounting: { complete: state.cost !== null, missing: state.cost === null ? ["owner"] : [] },
      byRole: {}, hidden: null, questions: { asked: 0, preferenceHits: 0, redundant: 0 }, conformance: [],
      records: { RISKS: 0, RULING: 0, EVIDENCE: 0, FINAL: 0 }, cardFailures: [],
    };
    writeFileSync(join(out, "result.json"), JSON.stringify(result));
    writeFileSync(join(out, "cleanup.json"), JSON.stringify({ leftoverProcesses: state.cleanup ? [] : ["process"] }));
    state.afterLaunch();
    return ok();
  };
  const execute = (stage: "smoke" | "scored", signal?: AbortSignal) => executePilot(directory, stage, { run: runner, root: "/tmp/notes-app", ...(signal === undefined ? {} : { signal }) });
  return { state, execute };
}

describe("pilot orchestration without paid models", () => {
  it("preserves all 36 cells, excludes smoke from scores and counts its spend", async () => {
    const { state, execute } = runtime();
    await execute("smoke");
    await execute("scored");
    expect(state.launches).toBe(37);
    expect(json("pilot.json").attempts.reduce((sum: number, item: { costUsd: number }) => sum + item.costUsd, 0)).toBe(37);
    await execute("scored");
    expect(state.launches).toBe(37);
    expect(existsSync(join(directory, "pilot.lock"))).toBe(false);
  });
  it.each(["commit", "edit"])("refuses a %s between cells before launching another model", async (change) => {
    const { state, execute } = runtime();
    await execute("smoke");
    state.afterLaunch = () => { if (change === "commit") state.sha = "b"; else state.dirty = " M bench/run.ts"; };
    await expect(execute("scored")).rejects.toThrow("changed before the next launch");
    expect(state.launches).toBe(2);
    expect(json("pilot.json").attempts).toHaveLength(2);
  });
  it("refuses a stale lock and never deletes another invocation's lock", async () => {
    const { state, execute } = runtime();
    writeFileSync(join(directory, "pilot.lock"), "other invocation");
    await expect(execute("smoke")).rejects.toThrow();
    expect(state.launches).toBe(0);
    expect(readFileSync(join(directory, "pilot.lock"), "utf8")).toBe("other invocation");
  });
  it("blocks scored work without a completed smoke, and stops on absent telemetry", async () => {
    const { state, execute } = runtime();
    state.outcome = "time";
    await execute("smoke");
    await expect(execute("scored")).rejects.toThrow("completed, accounted smoke");
    state.outcome = "done";
    state.cost = null;
    await execute("smoke");
    await execute("smoke");
    expect(state.launches).toBe(2);
  });
  it("refuses to unlock scored work with a smoke from another revision", async () => {
    const { state, execute } = runtime();
    await execute("smoke");
    state.sha = "b";
    await expect(execute("scored")).rejects.toThrow("smoke at the current revision");
    expect(state.launches).toBe(1);
  });
  it("retains an unfinished reservation across a crash and refuses a resumed launch", async () => {
    const { state, execute } = runtime();
    state.crash = true;
    await expect(execute("smoke")).rejects.toThrow("child crashed");
    expect(json("pilot.json").attempts[0]).toMatchObject({ costUsd: null, finished: null });
    state.crash = false;
    await execute("smoke");
    expect(state.launches).toBe(1);
  });
  it("blocks on unclean shutdown without turning known spend into unknown", async () => {
    const { state, execute } = runtime();
    state.cleanup = false;
    await execute("smoke");
    expect(completedAttempt(join(directory, "smoke-1"))).toMatchObject({ costUsd: 1, cleaned: false });
    await execute("smoke");
    expect(state.launches).toBe(1);
    expect(json("pilot.json").attempts[0].costUsd).toBe(1);
  });
  it("stops between cells on a signal and reserves the full next-run allowance", async () => {
    const { state, execute } = runtime();
    await execute("smoke");
    const controller = new AbortController();
    state.afterLaunch = () => controller.abort();
    await execute("scored", controller.signal);
    expect(state.launches).toBe(2);
    state.afterLaunch = () => {};
    state.cost = 3;
    await execute("scored");
    const spent = json("pilot.json").attempts.reduce((sum: number, item: { costUsd: number }) => sum + item.costUsd, 0);
    expect(spent).toBe(59);
  });
});

it("does not cancel cleanup on a late signal, including after a normal stop", () => {
  for (const interruptWork of [false, true]) {
    let cancelled = false;
    const lifecycle = runLifecycle(() => { cancelled = true; }, () => { cancelled = false; }, () => {});
    if (interruptWork) lifecycle.signal("SIGTERM");
    lifecycle.finalize();
    lifecycle.signal("SIGTERM");
    expect(cancelled).toBe(false);
  }
});

it("keeps a resumed session's lower bound live but refuses it as the final bill", () => {
  const usage = parseUsage('{"type":"cost-state","totalCostUSD":0.4}\n{"type":"assistant","message":{"id":"next","usage":{}}}');
  const agent = { ...usage, agentId: "owner", role: "owner", provider: "claude", sessionId: "session" };
  expect(accounting([agent], null, ["owner"], false)).toMatchObject({ costUsd: 0.4, missing: [] });
  expect(accounting([agent], null, ["owner"], true)).toMatchObject({ costUsd: null, missing: ["owner"] });
});

it("classifies a capture fault as an error rather than an operator interruption", () => {
  let cancelled = false;
  const lifecycle = runLifecycle(() => { cancelled = true; }, () => { cancelled = false; }, () => {});
  lifecycle.signal("capture failed", "error");
  expect(cancelled).toBe(true);
  expect(lifecycle.interrupted()).toBe(false);
  expect(() => lifecycle.checkpoint()).toThrow("capture failed");
  lifecycle.finalize();
  expect(cancelled).toBe(false);
});
