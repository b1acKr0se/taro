import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { readCacheFacts } from "./prompt-cache";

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
