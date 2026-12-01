/**
 * Idle compaction (TR-015): an owner or manager left idle with a large context
 * is compacted just before its prompt cache expires, so the compaction reads the
 * context cached and the user's return reads a small one. The expiry is the agent's
 * own (TR-145): the lifetime its newest request wrote, read from its transcript (TR-303).
 */
import { z } from "zod";

import { cacheState, type AgentCache } from "./prompt-cache";
import type { Role } from "./project";
import type { CompactionStage } from "./state";

/** Compaction starts this long before the cache expires; once it has, it would cost a full uncached read whether or not the user returns. */
export const IDLE_COMPACT_LEAD_MS = 60_000;

/**
 * Where the agent is in the idle pipeline: `running` from the handoff request until the reload's turn
 * ends, then `done` until a turn the pipeline did not cause ends. Only `none` may start one, so an
 * agent the compaction left above the threshold is not compacted again every hour.
 */
export const IdleCompactionSchema = z.enum(["none", "running", "done"]);
export type IdleCompaction = z.infer<typeof IdleCompactionSchema>;

/** The idle state after a turn ends; `stage` is the compaction stage the turn ended in. */
export function idleCompactionAfterTurn(current: IdleCompaction, stage: CompactionStage): IdleCompaction {
  // The handoff and /compact turns are the pipeline's own; the first turn ending outside them is the reload.
  if (stage !== "none") return current;
  return current === "running" ? "done" : "none";
}

export interface IdleCandidate {
  role: Role;
  /** Paseo's status: only `idle` qualifies (not running, initializing, error or closed). */
  status: string;
  pendingPermissions: number;
  stage: CompactionStage;
  idle: IdleCompaction;
  /** What the agent's newest request said about its cache; null when unknown (another provider, no transcript): never compacted. */
  cache: AgentCache | null | undefined;
  /** The model Paseo runs it on: a changed one has a cold cache. */
  model: string | null;
  usedTokens: number | null | undefined;
}

export function idleCompactionDue(candidate: IdleCandidate, thresholdTokens: number, now: number): boolean {
  if (candidate.role !== "owner" && candidate.role !== "manager") return false;
  if (candidate.status !== "idle" || candidate.pendingPermissions > 0) return false;
  if (candidate.stage !== "none" || candidate.idle !== "none") return false;
  if (typeof candidate.usedTokens !== "number" || candidate.usedTokens <= thresholdTokens) return false;
  if (candidate.cache === null || candidate.cache === undefined) return false;
  const state = cacheState(candidate.cache, { now, running: false, agentModel: candidate.model });
  return state.kind === "warm" && state.remainingMs <= IDLE_COMPACT_LEAD_MS;
}
