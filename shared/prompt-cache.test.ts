import { describe, expect, it } from "vitest";

import { cacheLines, cacheState, durationText, latestCacheFacts } from "./prompt-cache";

const request = (timestamp: string, written: Record<string, number>, read = 0, model = "claude-haiku-5-5") =>
  JSON.stringify({ timestamp, message: { role: "assistant", model, usage: { cache_read_input_tokens: read, cache_creation: written } } });

describe("prompt cache", () => {
  it("reads the lifetime the newest request wrote, 5 minutes when it cannot tell", () => {
    const oneHour = latestCacheFacts([request("2026-01-01T10:00:00Z", { ephemeral_5m_input_tokens: 10 }), request("2026-01-01T10:01:00Z", { ephemeral_1h_input_tokens: 500 }, 2000)].join("\n"));
    expect(oneHour).toMatchObject({ lifetimeMs: 3_600_000, cachedTokens: 2500, lastRequestAt: "2026-01-01T10:01:00Z" });
    expect(latestCacheFacts(request("2026-01-01T10:00:00Z", { ephemeral_5m_input_tokens: 10 }))?.lifetimeMs).toBe(300_000);
    expect(latestCacheFacts("not json\n{\"cache_creation\"")).toBeNull();
  });

  it("is warm until the lifetime after the newest request, then cold; running is in use; another model is cold", () => {
    const cache = latestCacheFacts(request("2026-01-01T10:00:00Z", { ephemeral_5m_input_tokens: 81_000 }))!;
    const at = (seconds: number, running = false, agentModel = "claude/claude-haiku-5-5[1m]") => cacheState(cache, { now: Date.parse("2026-01-01T10:00:00Z") + seconds * 1000, running, agentModel });
    expect(at(80)).toEqual({ kind: "warm", remainingMs: 220_000 });
    expect(at(300)).toEqual({ kind: "cold", agoMs: 0, reason: "expired" });
    expect(at(1000, true)).toEqual({ kind: "inUse" });
    expect(at(10, false, "claude/claude-opus-5-5")).toMatchObject({ kind: "cold", reason: "model" });
    expect(cacheLines(cache, at(80))).toEqual({ headline: "Warm · 3m 40s left", detail: ["81k tokens cached"] });
    expect(durationText(3_900_000)).toBe("1h 5m");
  });

  it("ignores an API error's synthetic entry, which made no request", () => {
    const synthetic = JSON.stringify({ timestamp: "2026-01-01T10:05:00Z", isApiErrorMessage: true, message: { role: "assistant", model: "<synthetic>", usage: { input_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 0 } } } });
    const cache = latestCacheFacts([request("2026-01-01T10:00:00Z", { ephemeral_5m_input_tokens: 81_000 }), synthetic].join("\n"))!;
    expect(cache).toMatchObject({ lastRequestAt: "2026-01-01T10:00:00Z", model: "claude-haiku-5-5", cachedTokens: 81_000 });
  });

  it("takes a dated id and its alias, or a context suffix, for one model", () => {
    const cache = latestCacheFacts(request("2026-01-01T10:00:00Z", { ephemeral_5m_input_tokens: 5 }, 0, "claude-haiku-4-5-20251001"))!;
    const state = (agentModel: string) => cacheState(cache, { now: Date.parse("2026-01-01T10:00:10Z"), running: false, agentModel }).kind;
    expect(state("claude-haiku-4-5")).toBe("warm");
    expect(state("claude/claude-haiku-4-5[1m]")).toBe("warm");
    expect(state("claude-sonnet-5-5")).toBe("cold");
    const opus = latestCacheFacts(request("2026-01-01T10:00:00Z", { ephemeral_5m_input_tokens: 5 }, 0, "claude-opus-5-5"))!;
    const opusState = (agentModel: string) => cacheState(opus, { now: Date.parse("2026-01-01T10:00:10Z"), running: false, agentModel }).kind;
    expect(opusState("claude-opus-5")).toBe("cold");
    expect(opusState("claude/claude-opus-5-5[1m]")).toBe("warm");
    expect(opusState("opus")).toBe("warm");
  });
});
