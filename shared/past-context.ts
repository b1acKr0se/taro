/**
 * An agent's context usage when Paseo has none to give. Paseo forgets an agent's usage when it archives
 * it, and for a live one after a daemon restart or while it sits unloaded, so the board takes the
 * reading Taro's stats saved at the agent's last turn end or archive (TR-156). Without a reading the
 * chat's context ring disappears.
 */
import type { AgentBrief, Board } from "./contracts";
import type { TicketStats } from "./stats";

/** The brief with the context pair its stats saved, when it has none of its own and both halves were saved. */
function withSaved<T extends AgentBrief>(agent: T, saved: Record<string, { contextTokens: number | null; contextMaxTokens: number | null }> | undefined): T {
  if (agent.contextUsedTokens !== null && agent.contextMaxTokens !== null) return agent;
  const record = saved?.[agent.id];
  if (record === undefined || record.contextTokens === null || record.contextMaxTokens === null) return agent;
  return { ...agent, contextUsedTokens: record.contextTokens, contextMaxTokens: record.contextMaxTokens };
}

/** The board with each agent (past, owner or live subagent) missing its context usage given the pair its ticket's stats saved. */
export function withSavedContext(board: Board, stats: readonly TicketStats[]): Board {
  const saved = new Map(stats.map((ticket) => [ticket.ticket, ticket.agents]));
  let changed = false;
  const fill = <T extends AgentBrief>(agent: T, ticket: string): T => {
    const filled = withSaved(agent, saved.get(ticket));
    if (filled !== agent) changed = true;
    return filled;
  };
  const cards = board.cards.map((card) => {
    const owner = card.owner === null || card.owner === undefined ? card.owner : fill(card.owner, card.id);
    const subagents = card.subagents === undefined ? card.subagents : card.subagents.map((agent) => fill(agent, card.id));
    const pastAgents = card.pastAgents.map((agent) => fill(agent, card.id));
    return owner === card.owner && subagents === card.subagents && pastAgents.every((agent, index) => agent === card.pastAgents[index]) ? card : { ...card, owner, subagents, pastAgents };
  });
  return changed ? { ...board, cards } : board;
}

/** A project manager's brief, whose stats sit under whichever ticket key held its turns. */
export function withSavedManagerContext<T extends AgentBrief>(manager: T, stats: readonly TicketStats[]): T {
  const holder = stats.find((ticket) => ticket.agents[manager.id] !== undefined);
  return withSaved(manager, holder?.agents);
}
