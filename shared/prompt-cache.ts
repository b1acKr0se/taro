/**
 * How warm an agent's prompt cache is. The provider keeps the cache for a lifetime counted from the
 * agent's newest request, and which lifetime (5 minutes or 1 hour) a request wrote is in the
 * response's usage: Claude Code switches between them with its version, the plan's limits and a
 * setting, so it is read from the agent's own transcript rather than assumed.
 */
import { z } from "zod";

export const FIVE_MINUTES_MS = 5 * 60_000;
export const ONE_HOUR_MS = 60 * 60_000;

/** What an agent's newest request said about its cache. */
export const AgentCacheSchema = z.object({
  /** How long the provider keeps the cache after that request. */
  lifetimeMs: z.number(),
  /** When that request was made (ISO): the cache expires `lifetimeMs` after it. */
  lastRequestAt: z.string(),
  /** Tokens that request left in the cache (read plus written). */
  cachedTokens: z.number().nullable().default(null),
  /** The model that request ran on: a different one now starts a cache of its own. */
  model: z.string().nullable().default(null),
});
export type AgentCache = z.infer<typeof AgentCacheSchema>;

/** The newest assistant request in a piece of a Claude Code transcript, or null when it holds none. */
export function latestCacheFacts(transcript: string): AgentCache | null {
  const lines = transcript.split("\n");
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index] ?? "";
    if (!line.includes('"cache_creation')) continue;
    let entry: { timestamp?: unknown; message?: { role?: unknown; model?: unknown; usage?: Record<string, unknown> } };
    try {
      entry = JSON.parse(line) as typeof entry;
    } catch {
      continue; // a line cut by the tail's start or still being written
    }
    const usage = entry.message?.usage;
    // An API error or an interrupted turn is written as a `<synthetic>` request with no usage: it made no request, so the cache stands as the one before left it.
    if (entry.message?.model === "<synthetic>") continue;
    if (entry.message?.role !== "assistant" || usage === undefined || typeof entry.timestamp !== "string" || Number.isNaN(Date.parse(entry.timestamp))) continue;
    const written = usage.cache_creation as { ephemeral_5m_input_tokens?: unknown; ephemeral_1h_input_tokens?: unknown } | undefined;
    const oneHour = typeof written?.ephemeral_1h_input_tokens === "number" ? written.ephemeral_1h_input_tokens : 0;
    const fiveMinutes = typeof written?.ephemeral_5m_input_tokens === "number" ? written.ephemeral_5m_input_tokens : 0;
    const read = typeof usage.cache_read_input_tokens === "number" ? usage.cache_read_input_tokens : 0;
    // A request that wrote nothing keeps the lifetime of what it read, which the next older request says; the cautious one stands in.
    if (read + oneHour + fiveMinutes === 0) continue;
    const lifetimeMs = oneHour > 0 ? ONE_HOUR_MS : FIVE_MINUTES_MS;
    return {
      lifetimeMs,
      lastRequestAt: entry.timestamp,
      cachedTokens: read + oneHour + fiveMinutes,
      model: typeof entry.message?.model === "string" ? entry.message.model : null,
    };
  }
  return null;
}

export type CacheState =
  | { kind: "inUse" }
  | { kind: "warm"; remainingMs: number }
  | { kind: "cold"; agoMs: number; reason: "expired" | "model" };

/**
 * `claude-opus-5-5[1m]`, `claude-haiku-4-5` and the dated `claude-haiku-4-5-20251001` are one model each: Paseo's name may
 * carry a context suffix or be an alias of the id the transcript records. A different model shares neither name.
 */
function sameModel(requestModel: string | null, agentModel: string | null): boolean {
  if (requestModel === null || agentModel === null) return true;
  const bare = (name: string) => name.replace(/\[.*\]$/, "").replace(/^claude\//, "").replace(/-\d{8}$/, "");
  const request = bare(requestModel);
  const agent = bare(agentModel);
  // A bare family alias (`opus`) names no version, so it matches by containment; a versioned name must match whole.
  const alias = (name: string) => !/\d/.test(name);
  return request === agent || (alias(agent) && request.includes(agent)) || (alias(request) && agent.includes(request));
}

export function cacheState(cache: AgentCache, input: { now: number; running: boolean; agentModel: string | null }): CacheState {
  if (input.running) return { kind: "inUse" };
  const last = Date.parse(cache.lastRequestAt);
  const expiresAt = last + cache.lifetimeMs;
  if (!sameModel(cache.model, input.agentModel)) return { kind: "cold", agoMs: Math.max(0, input.now - last), reason: "model" };
  if (input.now >= expiresAt) return { kind: "cold", agoMs: input.now - expiresAt, reason: "expired" };
  return { kind: "warm", remainingMs: expiresAt - input.now };
}

/** "3m 40s", "45s", "1h 5m": the largest two units, seconds only under a minute-and-a-bit. */
export function durationText(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`.replace(" 00s", "");
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`.replace(" 0m", "");
}

/** The lines the ring's tooltip shows under the context numbers. */
export function cacheLines(cache: AgentCache, state: CacheState): { headline: string; detail: string[] } {
  const tokens = cache.cachedTokens === null || cache.cachedTokens <= 0 ? [] : [`${tokensText(cache.cachedTokens)} tokens cached`];
  if (state.kind === "inUse") return { headline: "In use", detail: tokens };
  if (state.kind === "warm") return { headline: `Warm · ${durationText(state.remainingMs)} left`, detail: tokens };
  if (state.reason === "model") return { headline: "Cold · model changed", detail: ["The next message re-reads the whole chat"] };
  return { headline: `Cold · expired ${durationText(state.agoMs)} ago`, detail: ["The next message re-reads the whole chat"] };
}

function tokensText(value: number): string {
  if (value >= 1_000_000) return `${Math.round(value / 1_000_000)}m`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(value);
}
