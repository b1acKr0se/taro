/** Used by the CLI under Node type stripping as well as by the plugin. */
export const PROJECT_STAGES = ["stable", "prototype"] as const;
export type ProjectStage = (typeof PROJECT_STAGES)[number];

/** Older tickets have no snapshot. Only an explicit opt-in can relax their workflow. */
export function ticketStage(ticket: { extra: Record<string, unknown>; labels: readonly string[] }): ProjectStage {
  if (ticket.labels.includes("shape") || ticket.labels.includes("investigation")) return "stable";
  return ticket.extra.workflow_stage === "prototype" && !ticket.labels.includes("risk") ? "prototype" : "stable";
}
