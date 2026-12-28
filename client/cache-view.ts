import type { AgentBrief } from "../shared/contracts";
import type { CacheView } from "./context-meter";

/** What the context ring needs of an agent's brief to draw its prompt cache; null when the brief knows none. */
export function cacheViewOf(brief: Pick<AgentBrief, "cache" | "status" | "model">): CacheView | null {
  return brief.cache === undefined || brief.cache === null ? null : { cache: brief.cache, running: brief.status === "running", agentModel: brief.model };
}
