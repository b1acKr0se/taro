/**
 * Whether a ticket is parked, read from its notes: the one rule Paseo's board (`server/board.ts` through
 * `pauseView` in `shared/pause.ts`) and `taro board` (`shared/board-text.ts`) share, so they cannot disagree.
 * Park's records are described in `shared/pause.ts`.
 *
 * Pure and import-light, for the `taro` command under plain Node type stripping: erasable TypeScript
 * only, `.ts` import extensions, nothing of zod's.
 */
import { roundRecords } from "./execution.ts";

/** A HOLD whose reason starts with this is a park; the manager's own holds never do. */
export const PARKED_REASON = "parked by the user";
/** What a park's HOLD said before it was renamed: still read as one, so no ticket needs rewriting. */
export const PAUSED_REASON = "paused by the user";
/** The HOLD of a Queued ticket parked before anyone started it: its Resume returns it to the queue. */
export const BEFORE_IT_STARTED = "before it started";
/** What a park of a ticket awaiting acceptance says: no handoff, its owner and PR untouched; Resume lifts it. */
export const WHILE_AWAITING = "while awaiting acceptance";
export const AWAITING_STATUS = "Awaiting acceptance";

export interface PausedHold {
  /** The HOLD record's time as written, or null when it has none. */
  at: string | null;
  /** The pause went ahead without a HANDOFF (the owner did not answer, or had already gone). */
  withoutHandoff: boolean;
  /** Parked while Queued with no owner: nothing to hand off, and Resume returns it to the queue. */
  notStarted: boolean;
  /** Parked while Awaiting acceptance: nothing stopped, and Resume brings the Accept card back. */
  awaiting?: boolean;
}

/**
 * The newest HOLD record's reason when no RELEASE record follows it, else null. A record reads
 * `HOLD <time> — <reason>`; the reason is what follows the first dash, or the whole record.
 */
export function holdReason(notes: string | null): string | null {
  const records = roundRecords(notes).filter((record) => /^(?:HOLD|RELEASE)\b/.test(record));
  const last = records[records.length - 1];
  if (last === undefined || !last.startsWith("HOLD")) return null;
  const body = last.replace(/^HOLD\b\s*/, "");
  const reason = /\s(?:—|--|-)\s+([\s\S]+)$/.exec(body)?.[1] ?? body;
  return reason.replace(/\s+/g, " ").trim() || "no reason given";
}

/** Whether a HOLD's reason is the user's park, in its current or its older words. */
export function isParkReason(reason: string): boolean {
  const lower = reason.toLowerCase();
  return lower.startsWith(PARKED_REASON) || lower.startsWith(PAUSED_REASON);
}

export function recordTime(record: string): string | null {
  return /^[A-Z][A-Z-]+\s+(\d{4}-\d{2}-\d{2}T[\d:.]+Z)/.exec(record)?.[1] ?? null;
}

export function lastHoldOrRelease(notes: string | null): string | null {
  const records = roundRecords(notes).filter((record) => /^(?:HOLD|RELEASE)\b/.test(record));
  return records[records.length - 1] ?? null;
}

/**
 * The pause in force: the newest HOLD or RELEASE record is a HOLD paused by the user. A park made
 * while awaiting acceptance ends with its delivery: a CHANGES-REQUESTED or DELIVERY-ENDED record after
 * it means the ticket went back to work, so a ticket delivered again shows its Accept card, not that park.
 */
export function pausedHold(notes: string | null): PausedHold | null {
  const reason = holdReason(notes);
  if (reason === null || !isParkReason(reason)) return null;
  const record = lastHoldOrRelease(notes) ?? "";
  const notStarted = reason.toLowerCase().includes(BEFORE_IT_STARTED);
  const awaiting = reason.toLowerCase().includes(WHILE_AWAITING);
  if (awaiting) {
    const records = roundRecords(notes);
    if (records.slice(records.lastIndexOf(record) + 1).some((later) => /^(?:CHANGES-REQUESTED|DELIVERY-ENDED)\b/.test(later))) return null;
  }
  return { at: recordTime(record), withoutHandoff: !notStarted && !awaiting && /\bno handoff\b/i.test(reason), notStarted, ...(awaiting ? { awaiting } : {}) };
}

/** Whether a park of a ticket awaiting acceptance is in force (see `pausedHold`). */
export function parkedWhileAwaiting(notes: string | null): boolean {
  return pausedHold(notes)?.awaiting === true;
}

/** The newest PAUSE-REQUESTED record's time, unless a HOLD or RELEASE since ended that pause. */
export function pauseRequestedAt(notes: string | null): string | null {
  const records = roundRecords(notes);
  for (let index = records.length - 1; index >= 0; index--) {
    const record = records[index] ?? "";
    if (/^(?:HOLD|RELEASE)\b/.test(record)) return null;
    if (/^PAUSE-REQUESTED\b/.test(record)) return recordTime(record);
  }
  return null;
}

/**
 * Whether the ticket is parked now: the board's "paused" state. A park still asking its owner for a
 * handoff is not yet one, and a live owner means it was started again (or never parked by Taro); a ticket
 * awaiting acceptance is parked with its owner left idle and alive, so only its records say.
 */
export function isParked(notes: string | null, ownerAlive: boolean, status: string | null): boolean {
  if (status === AWAITING_STATUS) return parkedWhileAwaiting(notes);
  if (pauseRequestedAt(notes) !== null || ownerAlive) return false;
  return pausedHold(notes) !== null;
}

/** Statuses Paseo's board reads a ticket's park in: a finished ticket has nothing to park. */
const PARKABLE_STATUSES: ReadonlySet<string> = new Set(["Queued", "Planning", "Ready", "In Progress", "Reviewing", AWAITING_STATUS, "Blocked"]);

/** What `taro board` and Paseo's board both ask: parked, for a top-level ticket (a child is parked through its parent) of a parkable status. */
export function isTicketParked(ticket: { status: string; parent: string | null; notes: string | null }, ownerAlive: boolean): boolean {
  return ticket.parent === null && PARKABLE_STATUSES.has(ticket.status) && isParked(ticket.notes, ownerAlive, ticket.status);
}
