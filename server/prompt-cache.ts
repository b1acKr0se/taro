/**
 * Each agent's prompt-cache facts from the tail of its Claude Code transcript. The board is built
 * synchronously per agent and polled, so `cacheOf` answers from memory and starts a refresh that
 * the next poll sees; the transcript is read again only when its size or time changed.
 */
import { open, stat } from "node:fs/promises";

import { latestCacheFacts, type AgentCache } from "../shared/prompt-cache";
import type { PaseoAgent } from "./host-types";
import { claudeConfigDirectory, findTranscript } from "./session-cost";

/** Enough tail for the newest request even after a large tool result. */
const TAIL_BYTES = 512 * 1024;

interface Entry {
  facts: AgentCache | null;
  signature: string;
  /** The read in flight, if any. */
  pending: Promise<void> | null;
}
const entries = new Map<string, Entry>();

export async function readCacheFacts(path: string): Promise<AgentCache | null> {
  const handle = await open(path, "r");
  try {
    const { size } = await handle.stat();
    const length = Math.min(size, TAIL_BYTES);
    const buffer = Buffer.alloc(length);
    await handle.read(buffer, 0, length, size - length);
    return latestCacheFacts(buffer.toString("utf8"));
  } finally {
    await handle.close();
  }
}

async function refresh(agent: Pick<PaseoAgent, "id" | "provider" | "cwd" | "persistence">, entry: Entry): Promise<void> {
  try {
    const sessionId = agent.persistence?.sessionId;
    if (agent.provider !== "claude" || typeof sessionId !== "string" || sessionId === "") return;
    const path = await findTranscript(claudeConfigDirectory(), agent.cwd, sessionId);
    if (path === null) return;
    const found = await stat(path);
    const signature = `${path}:${found.size}:${found.mtimeMs}`;
    if (signature === entry.signature) return;
    entry.facts = await readCacheFacts(path);
    entry.signature = signature;
  } catch {
    // a transcript that cannot be read leaves what was known: the ring just shows no cache
  } finally {
    entry.pending = null;
  }
}

function entryOf(agent: Pick<PaseoAgent, "id">): Entry {
  let entry = entries.get(agent.id);
  if (entry === undefined) {
    entry = { facts: null, signature: "", pending: null };
    entries.set(agent.id, entry);
  }
  return entry;
}

/** What is known of the agent's cache now (null the first time: its transcript is being read). */
export function cacheOf(agent: Pick<PaseoAgent, "id" | "provider" | "cwd" | "persistence">): AgentCache | null {
  const entry = entryOf(agent);
  if (entry.pending === null) entry.pending = refresh(agent, entry);
  return entry.facts;
}

/**
 * The agent's cache after reading its transcript again: the idle timer needs this, as facts one
 * poll old can predate a short turn that has just renewed the cache (TR-145).
 */
export async function freshCacheOf(agent: Pick<PaseoAgent, "id" | "provider" | "cwd" | "persistence">): Promise<AgentCache | null> {
  const entry = entryOf(agent);
  // A read already in flight may have started before the newest request: wait it out, then read once more.
  if (entry.pending !== null) await entry.pending;
  entry.pending = refresh(agent, entry);
  await entry.pending;
  return entry.facts;
}
