/** A paired pilot schedule and a conservative reservation before each paid run. */
import type { Variant } from "./variants.ts";

export function remainingBudget(costs: readonly (number | null)[], limit: number, reservation: number): { allowed: boolean; spent: number | null } {
  if (!Number.isFinite(limit) || limit <= 0 || !Number.isFinite(reservation) || reservation <= 0) throw new Error("budget and reservation must be positive finite numbers");
  if (costs.some((cost) => cost === null || !Number.isFinite(cost) || cost < 0)) return { allowed: false, spent: null };
  const spent = costs.reduce<number>((sum, cost) => sum + (cost ?? 0), 0);
  return { allowed: spent + reservation <= limit, spent };
}

export interface PilotCell { id: string; task: string; model: string; variant: Variant; repeat: number }
export function pilotSchedule(): PilotCell[] {
  const cells: PilotCell[] = [];
  for (let repeat = 1; repeat <= 3; repeat += 1) {
    for (const task of ["low-fix", "medium-feature", "high-design"]) {
      for (const model of ["claude/claude-sonnet-5-5", "claude/claude-haiku-5-5"]) {
        const variants: Variant[] = repeat % 2 === 1 ? ["current", "lean"] : ["lean", "current"];
        for (const variant of variants) cells.push({ id: `${task}-${model.split("/")[1]}-${repeat}-${variant}`, task, model, variant, repeat });
      }
    }
  }
  return cells;
}
