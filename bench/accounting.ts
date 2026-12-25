/** Live costs are lower bounds; final accounting requires a flushed native session total. */
import type { AgentUsage } from "./usage.ts";
import { totalSpend } from "./usage.ts";
import type { TicketStatsLike } from "./score.ts";

export function accounting(usage: readonly AgentUsage[], stats: TicketStatsLike | null, expected: readonly string[], final: boolean): { costUsd: number | null; observedUsd: number; missing: string[] } {
  const ids = [...new Set([...expected, ...usage.map((agent) => agent.agentId), ...Object.keys(stats?.agents ?? {})])];
  const missing: string[] = [];
  const costs = ids.map((id) => {
    const agent = usage.find((agent) => agent.agentId === id);
    const native = (final ? agent?.costUsd : agent?.observedUsd ?? agent?.costUsd) ?? null;
    const live = stats?.agents[id]?.costUsd ?? null;
    const cost = final ? native : native === null ? live : live === null ? native : Math.max(native, live);
    if (cost === null || !Number.isFinite(cost) || cost < 0) { missing.push(id); return null; }
    return cost;
  });
  return { costUsd: totalSpend(costs), observedUsd: costs.reduce<number>((sum, cost) => sum + (cost ?? 0), 0), missing };
}

/** Missing first readings get a short grace period, never an unlimited unmetered run. */
export function telemetryExpired(missing: readonly string[], since: Map<string, number>, now: number, graceMs = 120_000): boolean {
  for (const id of since.keys()) if (!missing.includes(id)) since.delete(id);
  for (const id of missing) if (!since.has(id)) since.set(id, now);
  return [...since.values()].some((time) => now - time >= graceMs);
}
