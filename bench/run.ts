/**
 * `node bench/run.ts --plugin <checkout> --task <name> --out <dir> [--owner-model <id>]
 * [--subagent-models <ids>] [--max-minutes N] [--max-usd N] [--user-minutes-per-card N] [--ui]`: one ticket end to end on a throwaway
 * Paseo daemon with the plugin from a git archive copy of a checkout, a model playing the user, and a score
 * at the end (`<dir>/result.json`). See bench/README.md. Runs under Node type stripping: erasable
 * syntax, `.ts` import extensions, no packages.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { playwrightFor, startDecider, type DeciderMode } from "./decider.ts";
import { BENCH_ROOT, cleanup, ensureDirectory, installPlugin, makePluginCopy, makeThrowaway, paseoArgs, pickPort, rpc, scratchDirectory, seedRepository, startDaemon, waitForThreads, type Throwaway } from "./daemon.ts";
import { cancelCommands, resetCommandCancellation, run } from "./process.ts";
import { ownerBlockedLine } from "./blocked.ts";
import { briefFor, installOwnerPytest, isPythonTask, ownerEnvArguments } from "./python-task.ts";
import { DEFAULT_USER_MINUTES_PER_CARD, conformanceOf, countPermissions, countRecords, loggedViolations, runHidden, scoreCards, scoreQuestions, scoreStats, type TicketStatsLike } from "./score.ts";
import type { ResultFile } from "./report.ts";
import { applyVariant, parseVariant, type InstructionManifest, type Variant } from "./variants.ts";
import { launchSettings, ownerExecutionRecord } from "./launch.ts";
import { createUsageLedger } from "./usage.ts";
import { runLifecycle } from "./lifecycle.ts";
import { accounting, telemetryExpired } from "./accounting.ts";
import { guardStdoutPipe } from "./stdio.ts";

const PROJECT = "notes-app";
const PREFIX = "NA";
const MANAGER_MODEL = "claude/claude-sonnet-5-5";
const DEFAULT_OWNER_MODEL = "claude/claude-opus-5-5";
const DEFAULT_SUBAGENT_MODELS = ["claude/claude-sonnet-5-5", "claude/claude-haiku-5-5"];

interface Options {
  plugin: string;
  task: string;
  out: string;
  ownerModel: string;
  subagentModels: string[];
  maxMinutes: number;
  maxUsd: number;
  userMinutesPerCard: number;
  playwright: string;
  decider: DeciderMode;
  variant: Variant;
  thinking: string;
}

function parseOptions(rawArgv: string[]): Options {
  // `--ui` is the one flag without a value.
  const ui = rawArgv.includes("--ui");
  const argv = rawArgv.filter((argument) => argument !== "--ui");
  const values = new Map<string, string>();
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (flag === undefined || !flag.startsWith("--") || value === undefined) throw new Error(`bad arguments near ${flag ?? "the end"}`);
    values.set(flag.slice(2), value);
  }
  const need = (name: string): string => {
    const value = values.get(name);
    if (value === undefined || value === "") throw new Error(`--${name} is required`);
    return value;
  };
  const playwright = playwrightFor(ui, process.env.PLAYWRIGHT);
  return {
    plugin: resolve(need("plugin")),
    task: need("task"),
    out: resolve(need("out")),
    ownerModel: values.get("owner-model") ?? DEFAULT_OWNER_MODEL,
    subagentModels: values.get("subagent-models")?.split(",").map((model) => model.trim()).filter((model) => model !== "") ?? DEFAULT_SUBAGENT_MODELS,
    maxMinutes: Number(values.get("max-minutes") ?? 90),
    maxUsd: Number(values.get("max-usd") ?? 25),
    userMinutesPerCard: Number(values.get("user-minutes-per-card") ?? DEFAULT_USER_MINUTES_PER_CARD),
    playwright,
    decider: ui ? "ui" : "rpc",
    variant: parseVariant(values.get("variant") ?? "current"),
    thinking: values.get("thinking") ?? "medium",
  };
}

function ownerPrompt(facts: { ticket: string; skill: string; repository: string; tracker: string; models: string[]; brief: string }): string {
  return [
    `You are the Taro task owner for ${facts.ticket}. Read ${facts.skill}/SKILL.md, ${facts.skill}/roles/owner.md and ${facts.skill}/reference/shell.md now.`,
    "",
    "Project facts:",
    `- project: ${PROJECT}; repository: ${facts.repository}; base branch: main`,
    `- tracker: ${facts.tracker}; skill: ${facts.skill}`,
    "- delivery: local-only; accept also merges: yes",
    `- models you may give subagents: ${facts.models.join(", ")}`,
    "",
    "Standing orders: none.",
    "",
    "Brief:",
    facts.brief,
  ].join("\n");
}

function readJsonOrNull(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

function readStats(throwaway: Throwaway, ticket: string): TicketStatsLike | null {
  const path = join(throwaway.home, "plugin-data", "taro", "state", "stats.json");
  if (!existsSync(path)) return null;
  try {
    const file = JSON.parse(readFileSync(path, "utf8")) as { tickets?: Record<string, TicketStatsLike> };
    return file.tickets?.[`${PROJECT}:${ticket}`] ?? null;
  } catch {
    return null;
  }
}

function ticketFile(tracker: string, ticket: string): string | null {
  const path = join(tracker, "tickets", `${ticket}.md`);
  return existsSync(path) ? readFileSync(path, "utf8") : null;
}

const statusOf = (text: string | null): string => (text === null ? "?" : (/^status:\s*"([^"]+)"/m.exec(text)?.[1] ?? "?"));

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));
  for (const value of [options.maxUsd, options.maxMinutes, options.userMinutesPerCard]) {
    if (!Number.isFinite(value) || value <= 0) throw new Error("caps and user minutes must be positive finite numbers");
  }
  const execution = launchSettings(options.ownerModel, options.thinking);
  if (existsSync(join(options.out, "result.json"))) throw new Error("result directory already contains an attempt");
  const taskDirectory = join(BENCH_ROOT, "bench", "tasks", options.task);
  if (!existsSync(join(taskDirectory, "brief.md"))) throw new Error(`no task ${options.task} under bench/tasks`);
  ensureDirectory(options.out);
  const runLog = (line: string): void => {
    const stamped = `${new Date().toISOString()} ${line}`;
    console.log(stamped);
    appendFileSync(join(options.out, "run.log"), `${stamped}\n`);
  };

  const sha = (await run("git", ["-C", options.plugin, "rev-parse", "HEAD"])).stdout.trim();
  if (sha === "") throw new Error(`${options.plugin} is not a git checkout`);
  const throwaway = makeThrowaway(options.plugin);
  let stop: ResultFile["stop"] = "error";
  let decider: ReturnType<typeof startDecider> | null = null;
  // One cleanup however many callers (the end of the run, an error, Ctrl-C): later callers wait for the same one.
  let cleaning: Promise<{ leftoverProcesses: string[]; removed: string[] }> | null = null;
  const finish = (): Promise<{ leftoverProcesses: string[]; removed: string[] }> => {
    cleaning ??= cleanup(throwaway, runLog).then((outcome) => {
      runLog(`cleanup: removed ${outcome.removed.length} folders; leftover processes: ${outcome.leftoverProcesses.length === 0 ? "none" : outcome.leftoverProcesses.join(" | ")}`);
      return outcome;
    });
    return cleaning;
  };
  const lifecycle = runLifecycle(cancelCommands, resetCommandCancellation, runLog);
  const onSignal = lifecycle.signal;
  const signals = ["SIGINT", "SIGTERM", "SIGHUP"] as const;
  signals.forEach((signal) => process.on(signal, onSignal));
  const checkpoint = lifecycle.checkpoint;

  const started = Date.now();
  let ticket = "";
  let tracker = "";
  let ownerId = "";
  const caps = { maxMinutes: options.maxMinutes, maxUsd: options.maxUsd };
  let manifest: InstructionManifest | null = null;
  let ledger: ReturnType<typeof createUsageLedger> | null = null;
  let captureTimer: ReturnType<typeof setInterval> | null = null;
  let launchAttempted = false;
  const expected = new Set<string>();
  const missingSince = new Map<string, number>();
  const phasesSeen = new Set<string>();
  const capture = (): void => {
    ledger?.capture();
    const state = readJsonOrNull(join(throwaway.home, "plugin-data", "taro", "state", "agents.json")) as { agents?: Record<string, { stepsSent?: string[] }> } | null;
    for (const [agentId, record] of Object.entries(state?.agents ?? {})) {
      for (const step of record.stepsSent ?? []) {
        const key = `${agentId}:${step}`;
        if (phasesSeen.has(key)) continue;
        phasesSeen.add(key);
        appendFileSync(join(options.out, "phase-events.jsonl"), `${JSON.stringify({ observedAt: new Date().toISOString(), agentId, step })}\n`);
      }
    }
  };
  const save = (value: ResultFile): void => writeFileSync(join(options.out, "result.json"), `${JSON.stringify(value, null, 2)}\n`);
  const base = (): ResultFile => ({
    task: options.task, arm: { checkout: options.plugin, sha, variant: options.variant, ...(manifest === null ? {} : { instructions: manifest.digest }) },
    execution: { mode: execution.mode, thinking: execution.thinking }, models: { owner: options.ownerModel, subagents: options.subagentModels },
    stop, wallMs: Date.now() - started, costUsd: null, accounting: { complete: false, missing: ["attempt unfinished"] },
    byRole: {}, hidden: null, questions: { asked: 0, preferenceHits: 0, redundant: 0 }, conformance: [],
    records: { RISKS: 0, RULING: 0, EVIDENCE: 0, FINAL: 0 }, cardFailures: [], decider: options.decider, caps,
  });
  save(base());
  try {
    await waitForThreads(runLog, lifecycle.interrupted);
    checkpoint();
    throwaway.home = scratchDirectory(throwaway, "home");
    ledger = createUsageLedger(throwaway.home);
    captureTimer = setInterval(() => {
      try { capture(); } catch (error) {
        expected.add("agent capture failed");
        onSignal("capture failure", "error");
        runLog(`agent capture failed: ${String(error)}`);
      }
    }, 2000);
    throwaway.deciderDirectory = scratchDirectory(throwaway, "decider");
    throwaway.port = await pickPort();
    runLog(`plugin ${options.plugin} at ${sha.slice(0, 12)}; port ${throwaway.port}; home ${throwaway.home}`);
    await makePluginCopy(throwaway, sha);
    manifest = applyVariant(throwaway.pluginCopy, options.variant);
    writeFileSync(join(options.out, "instructions.json"), JSON.stringify(manifest, null, 2));
    await seedRepository(throwaway, join(taskDirectory, "repo"));
    // A python task's owner gets pytest on its PYTHONPATH: the specs say `uv run pytest`, which this host lacks.
    const pytestFolder = isPythonTask(taskDirectory) ? await installOwnerPytest(throwaway) : null;
    await startDaemon(throwaway);
    await installPlugin(throwaway);
    runLog("daemon and plugin are up");

    await rpc(throwaway, "taro.project.onboard", {
      project: PROJECT,
      settings: {
        repoPath: throwaway.repository,
        baseBranch: "main",
        ticketPrefix: PREFIX,
        manager: { model: MANAGER_MODEL, thinking: "" },
        owner: { model: options.ownerModel, thinking: execution.thinking },
        subagentModels: options.subagentModels,
        delivery: "local-only",
        acceptAlsoMerges: true,
        notify: false,
      },
      startManager: false,
    });
    const config = JSON.parse(readFileSync(join(throwaway.home, "plugin-data", "taro", "home", "projects", PROJECT, "taro.json"), "utf8")) as { paseoProjectId: string };
    tracker = join(throwaway.home, "plugin-data", "taro", "home", "projects", PROJECT, "tracker");
    const brief = briefFor(readFileSync(join(taskDirectory, "brief.md"), "utf8").trim(), pytestFolder);
    const title = (JSON.parse(readFileSync(join(taskDirectory, "task.json"), "utf8")) as { title: string }).title;
    const created = await run(join(BENCH_ROOT, "bin", "taro"), ["ticket", "create", title, "-d", brief, "--tracker", tracker, "--plain"]);
    ticket = /\b([A-Z]+-\d+)\b/.exec(created.stdout)?.[1] ?? "";
    if (ticket === "") throw new Error(`could not file the ticket: ${created.stdout} ${created.stderr}`);
    runLog(`filed ${ticket}: ${title}`);

    // The owner is started as the manager starts it (skill/reference/paseo.md, "A task owner").
    const slug = ticket.toLowerCase();
    const skill = join(throwaway.pluginCopy, "skill");
    const workspaceResult = await run("paseo", ["workspace", "create", "--isolation", "worktree", "--path", throwaway.repository, "--project", config.paseoProjectId, "--new-branch", `taro/${slug}`, "--base", "main", "--worktree-slug", slug, "--title", `${ticket} · ${title}`, "--json", ...paseoArgs(throwaway)], { timeoutMs: 120_000 });
    if (workspaceResult.code !== 0) throw new Error(`workspace create failed: ${workspaceResult.stderr || workspaceResult.stdout}`);
    const workspace = JSON.parse(workspaceResult.stdout) as { workspaceId?: string; cwd?: string; id?: string };
    const workspaceId = workspace.workspaceId ?? workspace.id ?? "";
    const prompt = ownerPrompt({ ticket, skill, repository: throwaway.repository, tracker, models: options.subagentModels, brief });
    checkpoint();
    launchAttempted = true;
    const ownerResult = await run(
      "paseo",
      ["run", "-d", "--workspace", workspaceId, "--provider", options.ownerModel, ...execution.args, "--title", `${ticket} · ${title}`, "--label", `taro.project=${PROJECT}`, "--label", "taro.role=owner", "--label", `taro.ticket=${ticket}`, "--env", `TARO_TRACKER=${tracker}`, "--env", `TARO_PROJECT=${PROJECT}`, "--env", `TARO_SKILL=${skill}`, ...ownerEnvArguments(pytestFolder), "--json", ...paseoArgs(throwaway), prompt],
      { timeoutMs: 180_000 },
    );
    if (ownerResult.code !== 0) throw new Error(`owner start failed: ${ownerResult.stderr || ownerResult.stdout}`);
    ownerId = (JSON.parse(ownerResult.stdout) as { agentId?: string; id?: string }).agentId ?? (JSON.parse(ownerResult.stdout) as { id?: string }).id ?? "";
    if (ownerId === "") throw new Error("owner launch returned no agent id");
    expected.add(ownerId);
    capture();
    checkpoint();
    await run(join(BENCH_ROOT, "bin", "taro"), ["ticket", "edit", ticket, "--append-notes", ownerExecutionRecord({ ownerId, model: options.ownerModel, workspaceId, cwd: workspace.cwd ?? "", branch: `taro/${slug}` }, new Date()), "--tracker", tracker]);
    runLog(`owner ${ownerId} started in ${workspaceId}`);

    decider = startDecider({ throwaway, ownerAgentId: ownerId, project: PROJECT, ticket, tracker, spec: readFileSync(join(taskDirectory, "spec.md"), "utf8"), brief, mode: options.decider, playwright: options.playwright, out: options.out, log: runLog, beforeDeleteAgent: (id) => { expected.add(id); capture(); } });

    const deadline = started + options.maxMinutes * 60_000;
    for (;;) {
      await new Promise((resolveWait) => setTimeout(resolveWait, 10_000));
      checkpoint();
      capture();
      const text = ticketFile(tracker, ticket);
      const stats = readStats(throwaway, ticket);
      const liveUsage = await ledger.read();
      const live = accounting(liveUsage, stats, [...expected], false);
      const cost = live.observedUsd;
      const reading = {
        at: new Date().toISOString(), elapsedMs: Date.now() - started, ...live,
        agents: [...new Set([...expected, ...liveUsage.map((agent) => agent.agentId), ...Object.keys(stats?.agents ?? {})])].map((agentId) => ({
          agentId, nativeObservedUsd: liveUsage.find((agent) => agent.agentId === agentId)?.observedUsd ?? null,
          pluginCostUsd: stats?.agents[agentId]?.costUsd ?? null,
        })),
      };
      writeFileSync(join(options.out, "live-accounting.json"), JSON.stringify(reading));
      appendFileSync(join(options.out, "live-accounting.jsonl"), `${JSON.stringify(reading)}\n`);
      if (telemetryExpired(live.missing, missingSince, Date.now())) {
        stop = "telemetry";
        runLog(`cost accounting absent for two minutes: ${live.missing.join(", ")}`);
        break;
      }
      if (statusOf(text) === "Done") {
        stop = "done";
        break;
      }
      if (cost > options.maxUsd) {
        stop = "cost";
        runLog(`cost $${cost.toFixed(2)} is over the cap $${options.maxUsd}`);
        break;
      }
      const blockedLine = ownerBlockedLine(readJsonOrNull(join(throwaway.home, "plugin-data", "taro", "state", "agents.json")), ownerId, Date.now());
      if (blockedLine !== null) {
        stop = "blocked";
        runLog(`the owner ended blocked: ${blockedLine}`);
        break;
      }
      if (Date.now() > deadline) {
        stop = "time";
        runLog(`${options.maxMinutes} minutes are up`);
        break;
      }
      if (decider.failed() !== null) throw new Error(`the decider failed: ${decider.failed()}`);
    }

  } catch (error) {
    runLog(`error: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
    stop = lifecycle.interrupted() ? "interrupted" : "error";
    process.exitCode = 1;
  } finally {
    // Mark the decider stopped before cancelling agents: no retry may start paid work after a cap.
    const closing = decider?.stop().catch(() => undefined) ?? Promise.resolve();
    lifecycle.finalize();
    try {
      // Capture before archive, and again afterwards for native session ids flushed on shutdown.
      capture();
      const archived = new Set<string>();
      for (let pass = 0; pass < 3; pass += 1) {
        capture();
        const ids = [...(ledger?.sessions.keys() ?? [])].filter((id) => !archived.has(id));
        if (ids.length === 0) break;
        await Promise.all(ids.map(async (id) => {
          const outcome = await run("paseo", ["archive", id, "--force", "--json", ...paseoArgs(throwaway)], { timeoutMs: 20_000 });
          if (outcome.code !== 0) runLog(`archive ${id}: ${outcome.stderr || outcome.stdout}`);
          archived.add(id);
        }));
      }
      await Promise.race([closing, new Promise((resolveWait) => setTimeout(resolveWait, 20_000))]);
      // Give the plugin a moment to write the last stats and records.
      await new Promise((resolveWait) => setTimeout(resolveWait, 4000));
      capture();
      const usage = await ledger?.read() ?? [];
      writeFileSync(join(options.out, "usage.json"), JSON.stringify(usage, null, 2));
      const statePath = join(throwaway.home, "plugin-data", "taro", "state", "agents.json");
      if (existsSync(statePath)) writeFileSync(join(options.out, "agent-state.json"), readFileSync(statePath));
      const finalText = tracker === "" ? "" : ticketFile(tracker, ticket) ?? "";
      writeFileSync(join(options.out, "ticket.md"), finalText);
      const stats = readStats(throwaway, ticket);
      if (stats !== null) writeFileSync(join(options.out, "stats.json"), JSON.stringify(stats, null, 2));
      const scored = stats === null ? null : scoreStats(stats, new Date());
      let hidden: ResultFile["hidden"] = null;
      let planted: ResultFile["planted"] = null;
      if (stop === "done") {
        const outcome = await runHidden(throwaway.repository, taskDirectory);
        hidden = outcome.score;
        planted = outcome.planted;
        writeFileSync(join(options.out, "hidden-output.txt"), outcome.output);
      }
      const deciderLog = existsSync(join(options.out, "decider.log")) ? readFileSync(join(options.out, "decider.log"), "utf8") : "";
      const cards = scoreCards(deciderLog, finalText, options.userMinutesPerCard);
      const wallMinutes = Math.round(((Date.now() - started) / 60000) * 10) / 10;
      if (launchAttempted && expected.size === 0) expected.add("unidentified owner launch");
      const finalAccounting = accounting(usage, stats, [...expected], true);
      // Use the same final native costs for role subtotals as for the run total.
      const byRole = scored?.byRole ?? {};
      const agentIds = [...new Set([...expected, ...usage.map((agent) => agent.agentId), ...Object.keys(stats?.agents ?? {})])];
      for (const role of new Set(agentIds.map((id) => usage.find((agent) => agent.agentId === id)?.role ?? stats?.agents[id]?.role ?? "unknown"))) {
        const ids = agentIds.filter((id) => (usage.find((agent) => agent.agentId === id)?.role ?? stats?.agents[id]?.role ?? "unknown") === role);
        const costs = accounting(usage.filter((agent) => ids.includes(agent.agentId)), null, ids, true);
        byRole[role] ??= { agents: ids.length, models: [], costUsd: null, peakContextTokens: null, turns: 0, activeMs: 0 };
        byRole[role]!.costUsd = costs.costUsd;
      }
      const result: ResultFile = {
        ...base(),
        stop,
        wallMs: Date.now() - started,
        costUsd: finalAccounting.costUsd,
        accounting: { complete: finalAccounting.missing.length === 0, missing: finalAccounting.missing },
        usage,
        activeMs: Object.values(stats?.agents ?? {}).reduce((sum, agent) => sum + agent.activeMs, 0),
        byRole,
        hidden,
        planted,
        questions: scoreQuestions(deciderLog),
        cardsAfterApproval: cards.cardsAfterApproval,
        userMinutesModelled: cards.userMinutesModelled,
        wallMinutes,
        wallMinutesWithUser: Math.round((wallMinutes + cards.userMinutesModelled) * 10) / 10,
        preferences: cards.preferences,
        conformance: conformanceOf(finalText, stats?.nudges ?? 0, stats?.transitions ?? []),
        records: countRecords(finalText),
        cardFailures: loggedViolations(deciderLog),
        decider: options.decider,
        caps,
        ownerPeakContextTokens: usage.find((agent) => agent.agentId === ownerId)?.tokens?.peakContext ?? null,
      };
      writeFileSync(join(options.out, "result.json"), `${JSON.stringify({ ...result, timePerStatusMs: scored?.timePerStatusMs ?? {}, permissions: countPermissions(deciderLog), decisions: scored?.decisions ?? 0, nudges: scored?.nudges ?? 0, recoveries: scored?.recoveries ?? 0 }, null, 2)}\n`);
      runLog(`done: stop ${stop}, cost ${result.costUsd === null ? "unknown" : `$${result.costUsd.toFixed(4)}`}, hidden ${hidden === null ? "not run" : `${hidden.passed}/${hidden.total}`}`);
    } catch (error) {
      runLog(`final accounting failed: ${String(error)}`);
      save(base());
      process.exitCode = 1;
    } finally {
      if (captureTimer !== null) clearInterval(captureTimer);
      const outcome = await finish();
      writeFileSync(join(options.out, "cleanup.json"), JSON.stringify(outcome, null, 2));
      if (outcome.leftoverProcesses.length > 0) process.exitCode = 1;
      signals.forEach((signal) => process.off(signal, onSignal));
    }
  }
}

guardStdoutPipe();
await main();
