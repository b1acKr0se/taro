/** Sequential, resumable pilot; every launch is reserved in the ledger before it can spend. */
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { BENCH_ROOT } from "./daemon.ts";
import { run } from "./process.ts";
import { pilotSchedule, remainingBudget, type PilotCell } from "./pilot-plan.ts";
import { readResult, renderSpread, type ResultFile } from "./report.ts";

interface Attempt { cell: PilotCell; stage: "smoke" | "scored"; sha: string; directory: string; started: string; costUsd: number | null; finished: string | null }
interface Ledger { version: 1; budgetUsd: number; runUsd: number; maxMinutes: number; thinking: string; frozenSha: string | null; attempts: Attempt[] }
const writeJson = (path: string, value: unknown): void => { writeFileSync(`${path}.tmp`, JSON.stringify(value, null, 2)); renameSync(`${path}.tmp`, path); };

/** Reconcile a finished child after an interrupted parent; a missing result or cleanup stays unknown. */
export function completedAttempt(directory: string): { costUsd: number | null; result: ResultFile | null } {
  try {
    const result = readResult(directory);
    const cleanup = JSON.parse(readFileSync(join(directory, "cleanup.json"), "utf8"));
    return { result, costUsd: result.accounting?.complete === true && Array.isArray(cleanup.leftoverProcesses) && cleanup.leftoverProcesses.length === 0 ? result.costUsd : null };
  } catch { return { costUsd: null, result: null }; }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const values = new Map<string, string>();
  for (let index = 0; index < args.length; index += 2) {
    if (!args[index]?.startsWith("--") || args[index + 1] === undefined) throw new Error("expected --out <directory> --stage smoke|scored");
    values.set(args[index]!, args[index + 1]!);
  }
  const out = values.get("--out");
  const stage = values.get("--stage");
  if (out === undefined || (stage !== "smoke" && stage !== "scored")) throw new Error("expected --out <directory> --stage smoke|scored");
  const directory = resolve(out);
  mkdirSync(directory, { recursive: true });
  const lock = join(directory, "pilot.lock");
  // Exclusive creation prevents two invocations from both reserving the same allowance.
  writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }), { flag: "wx" });
  const controller = new AbortController();
  const stop = (): void => controller.abort();
  process.on("SIGINT", stop); process.on("SIGTERM", stop); process.on("SIGHUP", stop);
  try {
    const dirty = await run("git", ["-C", BENCH_ROOT, "status", "--porcelain"]);
    if (dirty.code !== 0 || dirty.stdout.trim() !== "") throw new Error("commit the runner and fixtures before launching a pilot");
    const head = await run("git", ["-C", BENCH_ROOT, "rev-parse", "HEAD"]);
    if (head.code !== 0) throw new Error("cannot identify runner revision");
    const sha = head.stdout.trim();
    const file = join(directory, "pilot.json");
    const ledger: Ledger = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { version: 1, budgetUsd: 60, runUsd: 3, maxMinutes: 15, thinking: "medium", frozenSha: null, attempts: [] };
    if (ledger.version !== 1 || ledger.budgetUsd !== 60 || ledger.runUsd !== 3 || ledger.maxMinutes !== 15 || ledger.thinking !== "medium") throw new Error("pilot configuration changed");
    for (const attempt of ledger.attempts) {
      const completed = completedAttempt(attempt.directory);
      attempt.costUsd = completed.costUsd;
      if (completed.costUsd !== null && attempt.finished === null) attempt.finished = new Date().toISOString();
    }
    if (stage === "scored") {
      if (!ledger.attempts.some((attempt) => attempt.stage === "smoke" && completedAttempt(attempt.directory).result?.stop === "done" && attempt.costUsd !== null)) throw new Error("a completed, accounted smoke is required before scored runs");
      ledger.frozenSha ??= sha;
      if (ledger.frozenSha !== sha) throw new Error("scored configuration is frozen; do not mix revisions in this pilot");
    }
    writeJson(file, ledger);
    const cells: PilotCell[] = stage === "scored" ? pilotSchedule().filter((cell) => !ledger.attempts.some((attempt) => attempt.stage === "scored" && attempt.cell.id === cell.id)) : [{ id: `smoke-${ledger.attempts.filter((attempt) => attempt.stage === "smoke").length + 1}`, task: "low-fix", model: "claude/claude-haiku-5-5", variant: "current", repeat: 0 }];
    for (const cell of cells) {
      const budget = remainingBudget(ledger.attempts.map((attempt) => attempt.costUsd), ledger.budgetUsd, ledger.runUsd);
      if (!budget.allowed || controller.signal.aborted) { console.log(`Stopped: ${budget.spent === null ? "missing accounting" : "budget or signal"}; observed total ${budget.spent ?? "unknown"}`); break; }
      const attempt: Attempt = { cell, stage, sha, directory: join(directory, cell.id), started: new Date().toISOString(), costUsd: null, finished: null };
      ledger.attempts.push(attempt);
      writeJson(file, ledger);
      console.log(`${attempt.started} starting ${cell.id}; observed $${budget.spent?.toFixed(4)}, reserving $${ledger.runUsd}`);
      const outcome = await run(process.execPath, [join(BENCH_ROOT, "bench", "run.ts"), "--plugin", BENCH_ROOT, "--task", cell.task, "--variant", cell.variant, "--owner-model", cell.model, "--thinking", ledger.thinking, "--max-usd", String(ledger.runUsd), "--max-minutes", String(ledger.maxMinutes), "--out", attempt.directory], { timeoutMs: 22 * 60_000, signal: controller.signal, terminationGraceMs: 120_000 });
      writeFileSync(join(directory, `${cell.id}.log`), outcome.stdout + outcome.stderr);
      const completed = completedAttempt(attempt.directory);
      attempt.costUsd = completed.costUsd;
      attempt.finished = new Date().toISOString();
      writeJson(file, ledger);
      const scored = ledger.attempts.filter((item) => item.stage === "scored").flatMap((item) => completedAttempt(item.directory).result ?? []);
      writeFileSync(join(directory, "report.md"), `# Lean instruction pilot\n\nSmoke attempts are excluded from scored tables but included in budget. Hidden-test coverage is conditional on completion.\n\n${renderSpread(scored)}`);
      console.log(`${attempt.finished} ${cell.id}: ${completed.result?.stop ?? "no result"}; cost ${attempt.costUsd ?? "unknown"}`);
      // An infrastructure or accounting failure needs investigation before another paid launch.
      if (attempt.costUsd === null || outcome.code !== 0 || completed.result?.stop === "telemetry") break;
    }
  } finally {
    unlinkSync(lock);
    process.off("SIGINT", stop); process.off("SIGTERM", stop); process.off("SIGHUP", stop);
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
