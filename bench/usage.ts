/** Auditable usage for every agent in a throwaway run, including the unlabelled decider. */
import { createReadStream, existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { claudeConfigDirectory, costStateOf, findTranscript } from "../server/session-cost.ts";

export interface TokenUsage { input: number; output: number; cacheRead: number; cacheWrite: number; peakContext: number; requests: number }
export interface Usage { observedUsd?: number | null; costUsd: number | null; tokens: TokenUsage | null; instructionPaths: string[] }
export interface AgentUsage extends Usage { agentId: string; provider: string; sessionId: string | null; role: string }
interface Session { agentId: string; provider: string; cwd: string; sessionId: string | null; role: string }
const number = (value: unknown): number | null => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;

function accumulator(): { add: (line: string) => void; result: () => Usage } {
  const requests = new Map<string, TokenUsage>();
  const paths = new Set<string>();
  let costUsd: number | null = null;
  let observedUsd: number | null = null;
  let incomplete = false;
  return {
    add(line) {
      const reading = number(costStateOf(line));
      if (reading !== null) { costUsd = reading; observedUsd = Math.max(observedUsd ?? 0, reading); }
      let entry: any;
      try { entry = JSON.parse(line); } catch { return; }
      if (entry.type === "user") costUsd = null;
      if (entry.type === "user" || entry.type === "assistant") {
        // Keep only page names, never transcript prose or reasoning in a public artifact.
        for (const match of line.matchAll(/(?:skill|templates)\/(?:[a-z-]+\/)*[a-z-]+\.md/g)) paths.add(match[0]);
      }
      if (entry.type !== "assistant" || entry.isSidechain === true) return;
      // A prior cost-state is stale once a resumed session issues another request.
      costUsd = null;
      const usage = entry.message?.usage;
      if (usage === undefined) return;
      const id = entry.message?.id;
      const input = number(usage.input_tokens);
      const output = number(usage.output_tokens);
      if (typeof id !== "string" || input === null || output === null) { incomplete = true; return; }
      const cacheRead = number(usage.cache_read_input_tokens);
      const cacheWrite = number(usage.cache_creation_input_tokens);
      if (cacheRead === null || cacheWrite === null) { incomplete = true; return; }
      const previous = requests.get(id);
      requests.set(id, { input: Math.max(previous?.input ?? 0, input), output: Math.max(previous?.output ?? 0, output), cacheRead: Math.max(previous?.cacheRead ?? 0, cacheRead), cacheWrite: Math.max(previous?.cacheWrite ?? 0, cacheWrite), peakContext: Math.max(previous?.peakContext ?? 0, input + cacheRead + cacheWrite), requests: 1 });
    },
    result() {
      let tokens: TokenUsage | null = null;
      if (requests.size > 0 && !incomplete) {
        tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, peakContext: 0, requests: requests.size };
        for (const item of requests.values()) {
          tokens.input += item.input; tokens.output += item.output; tokens.cacheRead += item.cacheRead; tokens.cacheWrite += item.cacheWrite;
          tokens.peakContext = Math.max(tokens.peakContext, item.peakContext);
        }
      }
      return { costUsd: number(costUsd), observedUsd, tokens, instructionPaths: [...paths].sort() };
    },
  };
}

export function parseUsage(text: string): Usage {
  const parser = accumulator();
  text.split("\n").forEach(parser.add);
  return parser.result();
}
export function totalSpend(costs: readonly (number | null)[]): number | null {
  return costs.some((cost) => number(cost) === null) ? null : costs.reduce<number>((sum, cost) => sum + (cost ?? 0), 0);
}

export function createUsageLedger(home: string): { capture: () => void; read: () => Promise<AgentUsage[]>; sessions: Map<string, Session> } {
  const sessions = new Map<string, Session>();
  const capture = (): void => {
    const directory = join(home, "agents");
    if (!existsSync(directory)) return;
    for (const folder of readdirSync(directory, { withFileTypes: true })) {
      if (!folder.isDirectory()) continue;
      for (const file of readdirSync(join(directory, folder.name))) {
        if (!file.endsWith(".json")) continue;
        try {
          const value = JSON.parse(readFileSync(join(directory, folder.name, file), "utf8"));
          if (typeof value.id !== "string" || typeof value.cwd !== "string") continue;
          const previous = sessions.get(value.id);
          sessions.set(value.id, { agentId: value.id, cwd: value.cwd, provider: value.provider, sessionId: value.persistence?.sessionId ?? previous?.sessionId ?? null, role: value.labels?.["taro.role"] ?? "decider" });
        } catch { /* A snapshot can be in flight; the next capture retries it. */ }
      }
    }
  };
  const read = async (): Promise<AgentUsage[]> => {
    const found: AgentUsage[] = [];
    for (const session of sessions.values()) {
      const path = session.provider === "claude" && session.sessionId !== null ? await findTranscript(claudeConfigDirectory(), session.cwd, session.sessionId) : null;
      const parser = accumulator();
      if (path !== null) {
        const lines = createInterface({ input: createReadStream(path, { encoding: "utf8" }), crlfDelay: Infinity });
        for await (const line of lines) parser.add(line);
      }
      found.push({ agentId: session.agentId, provider: session.provider, sessionId: session.sessionId, role: session.role, ...parser.result() });
    }
    return found;
  };
  return { capture, read, sessions };
}
