/**
 * Hiding a cancelled ticket (TR-277): the `hidden` label keeps the file and takes the ticket off the
 * board, its parent's children and the default ticket lists. Pure and import-free so the `taro`
 * command (plain `node` type stripping), the daemon and tests share it: erasable TypeScript only.
 */

export const HIDDEN_LABEL = "hidden";

interface HideFacts {
  id: string;
  status: string;
  labels: readonly string[];
  parent: string | null;
  dependsOn: readonly string[];
}

/** A ticket is hidden only while it is Cancelled: put back in the queue it shows again, whatever label it kept. */
export function isHidden(ticket: { labels: readonly string[]; status: string }): boolean {
  return ticket.status === "Cancelled" && ticket.labels.includes(HIDDEN_LABEL);
}

/**
 * Why `ticket` cannot be hidden, or null when it can: only a Cancelled ticket, with no child still
 * showing and no visible ticket still depending on it. `all` is every ticket in the tracker.
 */
export function hideRefusal(ticket: HideFacts, all: readonly HideFacts[]): string | null {
  if (ticket.status !== "Cancelled") return `${ticket.id} is ${ticket.status}: only a Cancelled ticket can be hidden.`;
  const children = all.filter((other) => other.parent === ticket.id && !isHidden(other));
  if (children.length > 0) return `${ticket.id} still has children showing (${children.map((child) => child.id).join(", ")}): hide them first.`;
  const dependents = all.filter((other) => other.id !== ticket.id && !isHidden(other) && other.dependsOn.includes(ticket.id));
  if (dependents.length > 0) return `${ticket.id} is still depended on by ${dependents.map((other) => other.id).join(", ")}: remove the dependency first.`;
  return null;
}
