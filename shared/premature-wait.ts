/**
 * An owner that ends its turn waiting for the user's acceptance while its ticket is not in Awaiting
 * acceptance (TR-252): no Accept card shows and nothing reaches Needs you. Pure.
 */

/** Statuses where the ticket cannot be waiting for acceptance any more or yet by design. */
const NOT_WORKED_ON: ReadonlySet<string> = new Set(["Done", "Cancelled", "Awaiting acceptance"]);

/** The ask ends the line (an optional PR reference or full stop after it), so "the merge plan" is not one. */
const ACCEPT_ENDS_LINE = /\b(?:accept(?:ance|ed|s)?|merge)\b(?:\s+(?:of\s+|on\s+)?(?:the\s+)?(?:PR|pull request)?\s*#?\d*)?[\s.!]*$/i;

/** Another thing the user is asked for: the line's main ask is that, whatever else it mentions. */
const OTHER_ASK = /\b(?:answers?|questions?|decisions?|replys?|replies|choices?|approval|review|plan)\b/i;

/**
 * A status line whose main ask is the user's accept or merge (`waiting: user's accept`), not one that
 * only mentions the word while waiting for something else (`your answer before the merge plan`).
 */
export function waitsForAcceptance(status: { state: string; text: string } | null): boolean {
  if (status === null || status.state !== "waiting") return false;
  return ACCEPT_ENDS_LINE.test(status.text) && !OTHER_ASK.test(status.text);
}

/** Whether the ending is an owner claiming acceptance while its ticket is still being worked on. */
export function waitsPrematurely(status: { state: string; text: string } | null, ticketStatus: string): boolean {
  return waitsForAcceptance(status) && !NOT_WORKED_ON.has(ticketStatus);
}

/**
 * Whether the plugin tells the owner on its `count`th premature ending in a row: the first, then the
 * second, fourth, eighth… so an owner that ignores the reminder is not told every turn.
 */
export function remindsAtCount(count: number): boolean {
  return count >= 1 && (count & (count - 1)) === 0;
}
