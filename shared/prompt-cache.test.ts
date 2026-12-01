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
});
