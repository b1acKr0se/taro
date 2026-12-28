import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { cacheOf, freshCacheOf, readCacheFacts } from "./prompt-cache";
import { findTranscript } from "./session-cost";

vi.mock("./session-cost", () => ({ claudeConfigDirectory: () => "/config", findTranscript: vi.fn() }));

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const entry = (timestamp: string, text: string, written = 100) =>
  JSON.stringify({ type: "assistant", timestamp, message: { role: "assistant", model: "claude-haiku-5-5", content: [{ type: "text", text }], usage: { cache_read_input_tokens: 10, cache_creation: { ephemeral_5m_input_tokens: written, ephemeral_1h_input_tokens: 0 } } } });

describe("readCacheFacts", () => {
  it("finds the newest request in a transcript far larger than the tail it reads, past a cut first line", async () => {
    const root = await mkdtemp(join(tmpdir(), "prompt-cache-"));
    roots.push(root);
    const path = join(root, "session.jsonl");
    const filler = Array.from({ length: 40 }, (_, index) => entry(`2026-01-01T09:${String(index).padStart(2, "0")}:00Z`, "x".repeat(40_000))).join("\n");
    await writeFile(path, `${filler}\n${entry("2026-01-01T10:00:00Z", "newest", 777)}\n`);
    expect(await readCacheFacts(path)).toMatchObject({ lastRequestAt: "2026-01-01T10:00:00Z", cachedTokens: 787 });
  });

  it("answers null for a transcript with no request in it", async () => {
    const root = await mkdtemp(join(tmpdir(), "prompt-cache-"));
    roots.push(root);
    const path = join(root, "empty.jsonl");
    await writeFile(path, '{"type":"summary"}\n');
    expect(await readCacheFacts(path)).toBeNull();
  });
});

describe("freshCacheOf (TR-145)", () => {
  it("reads the transcript again, where cacheOf answers with what the call before read", async () => {
    const root = await mkdtemp(join(tmpdir(), "prompt-cache-"));
    roots.push(root);
    const path = join(root, "session.jsonl");
    vi.mocked(findTranscript).mockResolvedValue(path);
    const agent = { id: "agent-fresh", provider: "claude", cwd: "/work", persistence: { sessionId: "session" } } as unknown as Parameters<typeof cacheOf>[0];

    await writeFile(path, `${entry("2026-01-01T10:00:00Z", "first")}\n`);
    expect((await freshCacheOf(agent))?.lastRequestAt).toBe("2026-01-01T10:00:00Z");

    // A short turn renewed the cache: the polled answer is one read behind, the fresh one is not.
    await writeFile(path, `${entry("2026-01-01T10:00:00Z", "first")}\n${entry("2026-01-01T10:03:30Z", "second", 200)}\n`);
    expect(cacheOf(agent)?.lastRequestAt).toBe("2026-01-01T10:00:00Z");
    expect((await freshCacheOf(agent))?.lastRequestAt).toBe("2026-01-01T10:03:30Z");
  });

  it("is null for an agent that is not Claude's or has no session yet", async () => {
    const other = { id: "agent-codex", provider: "codex", cwd: "/work", persistence: { sessionId: "s" } } as unknown as Parameters<typeof cacheOf>[0];
    expect(await freshCacheOf(other)).toBeNull();
  });
});
