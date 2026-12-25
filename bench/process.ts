/**
 * Every command the benchmark runs: its own process group, killed whole on a timeout or at cleanup, and
 * a record of the pids it started so cleanup can check for leftovers. Runs under Node type stripping.
 */
import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";

export interface RunResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

const started = new Map<number, string>();
const pendingCommands = new Set<() => void>();
let commandsCancelled = false;

/** Interrupt CLI requests, leaving the daemon alive long enough to stop and account for its agents. */
export function cancelCommands(): void {
  commandsCancelled = true;
  for (const cancel of pendingCommands) cancel();
}

/** Cleanup starts a new command scope after the interrupted run unwinds. */
export function resetCommandCancellation(): void { commandsCancelled = false; }

export function startedPids(): [number, string][] {
  return [...started.entries()];
}

export function killGroup(pid: number, signal: NodeJS.Signals = "SIGTERM"): void {
  try {
    process.kill(-pid, signal);
  } catch {
    try {
      process.kill(pid, signal);
    } catch {
      // already gone
    }
  }
}

export function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * The environment a benchmark command gets: the caller's own, minus the Paseo agent identity. Since Paseo 0.16
 * `paseo run` defaults to the caller's workspace, which does not exist on a throwaway daemon, so a run started
 * by an agent (as every benchmark is) failed every `paseo run` it made, such as the decider's.
 */
export function commandEnvironment(extra: Record<string, string | undefined> | undefined, base: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const { PASEO_AGENT_ID: _agent, PASEO_WORKSPACE_ID: _workspace, PASEO_AGENT_CWD: _directory, ...rest } = base;
  return { ...rest, ...extra };
}

/** Runs a command to its end or timeout. Only explicit benchmark cancellation rejects. */
export function run(command: string, args: readonly string[], options: { cwd?: string; env?: Record<string, string | undefined>; timeoutMs?: number; input?: string; signal?: AbortSignal; terminationGraceMs?: number } = {}): Promise<RunResult> {
  if (commandsCancelled) return Promise.reject(new Error("benchmark command interrupted"));
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: options.cwd, env: commandEnvironment(options.env), detached: true, stdio: ["pipe", "pipe", "pipe"] });
    if (child.pid !== undefined) started.set(child.pid, `${command} ${args.slice(0, 3).join(" ")}`);
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    child.stdout?.on("data", (chunk) => (stdout += String(chunk)));
    child.stderr?.on("data", (chunk) => (stderr += String(chunk)));
    child.stdin?.on("error", () => undefined);
    child.stdin?.end(options.input ?? "");
    let killing: ReturnType<typeof setTimeout> | null = null;
    const terminate = (): void => {
      if (child.pid === undefined) return;
      if (options.terminationGraceMs === undefined) killGroup(child.pid, "SIGKILL");
      else if (killing === null) {
        killGroup(child.pid, "SIGTERM");
        killing = setTimeout(() => { if (child.pid !== undefined) killGroup(child.pid, "SIGKILL"); }, options.terminationGraceMs);
      }
    };
    const cancel = (): void => {
      if (child.pid !== undefined) killGroup(child.pid, "SIGKILL");
      reject(new Error("benchmark command interrupted"));
    };
    pendingCommands.add(cancel);
    const timer = options.timeoutMs === undefined ? null : setTimeout(() => { timedOut = true; terminate(); }, options.timeoutMs);
    options.signal?.addEventListener("abort", terminate, { once: true });
    if (options.signal?.aborted === true) terminate();
    const clear = (): void => {
      pendingCommands.delete(cancel);
      if (timer !== null) clearTimeout(timer);
      if (killing !== null) clearTimeout(killing);
      options.signal?.removeEventListener("abort", terminate);
    };
    child.on("error", (error) => {
      clear();
      resolve({ code: null, stdout, stderr: stderr + String(error), timedOut });
    });
    child.on("close", (code) => {
      clear();
      if (child.pid !== undefined) started.delete(child.pid);
      resolve({ code, stdout, stderr, timedOut });
    });
  });
}

/** Starts a long-lived command in its own group, output to a file descriptor; the caller kills it by pid. */
export function startDetached(command: string, args: readonly string[], options: { cwd?: string; env?: Record<string, string | undefined>; logFd: number }): ChildProcess {
  const child = spawn(command, args, { cwd: options.cwd, env: commandEnvironment(options.env), detached: true, stdio: ["ignore", options.logFd, options.logFd] });
  if (child.pid !== undefined) started.set(child.pid, `${command} ${args.slice(0, 3).join(" ")}`);
  return child;
}
