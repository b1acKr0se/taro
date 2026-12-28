/**
 * The manager's actions in project settings, the crashed alert and the manager pane (TR-072):
 * resume the same agent and conversation, or start a fresh one. Pure.
 */

import { cacheState, durationText, type AgentCache } from "./prompt-cache";

export type ManagerActionKind = "launch" | "resume" | "fresh";

export const MANAGER_ACTION_LABELS: Readonly<Record<ManagerActionKind, string>> = {
  launch: "Start manager",
  resume: "Resume manager",
  fresh: "Start a fresh manager",
};

export const MANAGER_ACTION_SUCCESS: Readonly<Record<ManagerActionKind, string>> = {
  launch: "The manager started.",
  resume: "The manager resumed with its conversation.",
  fresh: "Fresh manager started; the old conversation is archived.",
};

/** The buttons the settings show and what they say: Start only without a manager, else Resume and a fresh start. */
export function managerSettingsActions(manager: { status: string } | null): { kinds: ManagerActionKind[]; description: string } {
  if (manager === null) return { kinds: ["launch"], description: "This project has no manager running. Start one; tickets are kept." };
  const crashed = manager.status === "error";
  return {
    kinds: ["resume", "fresh"],
    description: [
      crashed ? "The manager stopped with an error." : null,
      "Resume manager restarts the same manager in a new process, its conversation kept.",
      "Start a fresh manager archives this one (archived, not deleted) and starts a new conversation.",
      "Tickets are kept either way.",
    ]
      .filter((line) => line !== null)
      .join(" "),
  };
}

/** The manager pane's line over a crashed manager's chat, or null while it is fine. */
export function managerPaneNotice(manager: { status: string } | null): string | null {
  return manager !== null && manager.status === "error" ? "The manager stopped with an error. Resume manager brings it back with its conversation." : null;
}

/** Over this much context a manager whose prompt cache has expired offers Replace manager (TR-128). */
export const REPLACE_OFFER_TOKENS = 100_000;

export const REPLACE_MANAGER_LABEL = "Replace manager";

/** Why a manager's prompt cache is cold, and for how long. */
export interface ColdCache {
  reason: "expired" | "model";
  agoMs: number;
}

/**
 * Whether the manager pane offers Replace manager above the composer (TR-128): idle, its prompt
 * cache cold (so the next message rereads the whole context uncached) and over 100k tokens of
 * context. The cache is the manager's own (TR-145), from its newest request; an unknown cache
 * offers nothing. Returns why and for how long the cache has been cold, or null when not offered.
 */
export function replaceManagerOffered(manager: { status: string; contextUsedTokens: number | null; model: string | null; cache?: AgentCache | null | undefined } | null, now: number): ColdCache | null {
  if (manager === null || manager.status !== "idle") return null;
  if (manager.contextUsedTokens === null || manager.contextUsedTokens <= REPLACE_OFFER_TOKENS) return null;
  if (manager.cache === null || manager.cache === undefined) return null;
  const state = cacheState(manager.cache, { now, running: false, agentModel: manager.model });
  return state.kind === "cold" ? { reason: state.reason, agoMs: state.agoMs } : null;
}

/** The notice's words; `tokens` is the context as the meter writes it ("142k"). */
export function replaceManagerNotice(tokens: string, cold: ColdCache): string {
  const why = cold.reason === "model" ? "Its model changed, so its prompt cache is cold" : `Its prompt cache expired ${durationText(cold.agoMs)} ago`;
  return `${why} with ${tokens} tokens of context: your next message rereads all of it uncached. A fresh manager starts small; tickets are kept and this conversation is archived.`;
}

/** The presses that, while Replace manager is offered, first ask to replace (TR-161). */
export type ReplaceFirstAction = "catch-up" | "compact" | "suggestion" | "send";

const GO_AHEAD_LABELS: Readonly<Record<ReplaceFirstAction, string>> = {
  "catch-up": "Catch up anyway",
  compact: "Compact anyway",
  suggestion: "Send suggestion anyway",
  send: "Send anyway",
};

/** The dialog a press opens while Replace manager is offered: why, and the label of going ahead with it. */
export function replaceFirstDialog(action: ReplaceFirstAction, notice: string): { title: string; body: string; goAhead: string } {
  return {
    title: "Replace the manager first?",
    body: `${notice} Replacing it first is recommended.`,
    goAhead: GO_AHEAD_LABELS[action],
  };
}
