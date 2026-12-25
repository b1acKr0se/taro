import { hostname } from "node:os";

/** Permission and effort settings used by the benchmark, identical across instruction arms. */
export function launchSettings(model: string, thinking: string): { mode: string; thinking: string; args: string[] } {
  const provider = model.split("/")[0];
  const mode = provider === "claude" ? "bypassPermissions" : provider === "codex" ? "full-access" : null;
  if (mode === null) throw new Error(`unsupported benchmark provider: ${provider}`);
  return { mode, thinking, args: ["--mode", mode, ...(thinking === "" ? [] : ["--thinking", thinking])] };
}

/** The execution record must name the daemon's real host for its Accept gate. */
export function ownerExecutionRecord(facts: { ownerId: string; model: string; workspaceId: string; cwd: string; branch: string }, at: Date): string {
  return `EXECUTION ${at.toISOString().slice(0, 16)}Z — owner ${facts.ownerId}, model ${facts.model}, workspace ${facts.workspaceId}, worktree ${facts.cwd}, branch ${facts.branch}, host ${hostname()}`;
}
