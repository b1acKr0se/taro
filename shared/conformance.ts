/**
 * Workflow conformance (TR-207): whether a ticket's trail shows the workflow the owner's rules ask
 * for (`skill/roles/owner.md` with its level and phase pages, `skill/reference/tickets.md`, the plan and FINAL templates). The
 * benchmark gates on it and `bench/conformance.ts` runs it over a whole tracker. Pure, no Node
 * imports; it runs under `node` type stripping (the benchmark), so `.ts` import extensions and
 * erasable syntax only.
 */
import { ticketStage } from "./workflow-stage.ts";
import { planAnswerRecords } from "./approval-gate.ts";
import { parseEvidence } from "./evidence.ts";
import { reopenRound } from "./reopen.ts";
import { parseTicket } from "./ticket-format.ts";
import { isInvestigation, isLightLevel, isShape, ticketLevel } from "./ticket-level.ts";

export interface ConformanceViolation {
  kind: string;
  detail: string;
}

export interface ConformanceOptions {
  /** Nudges the plugin sent (the ticket's stats): each is the plugin correcting the owner. */
  nudges?: number;
  /** The ticket's status changes with times, as the plugin's stats record them; the sequence check needs them. */
  transitions?: { from?: string | null; to: string; at: string }[];
}

/**
 * The plan template's sections in order, each with its limit (lines for Goal and Size; the bullet
 * sections have no limit) and its place: sections of one `rank` may come in either order, as plans
 * before TR-311 put Choices I made before What you'll see and later ones put it after.
 */
export const PLAN_HEADINGS: readonly { heading: string; limit: number; rank: number; optional?: boolean }[] = [
  { heading: "Goal", limit: 1, rank: 0 },
  // Added by TR-311, so an older plan without it conforms.
  { heading: "Summary", limit: Infinity, rank: 1, optional: true },
  { heading: "What you'll see", limit: Infinity, rank: 2 },
  { heading: "Choices I made", limit: Infinity, rank: 2 },
  // An older plan's list of mockups: a plan now puts each image under its screen in What you'll see.
  { heading: "Mockups", limit: Infinity, rank: 3, optional: true },
  { heading: "Out of scope", limit: Infinity, rank: 4 },
  { heading: "How I'll prove it", limit: Infinity, rank: 5 },
  { heading: "Size", limit: 1, rank: 6 },
];

/** The FINAL template's sections in order, each with its bullet limit. */
export const FINAL_HEADINGS: readonly { heading: string; limit: number }[] = [
  { heading: "What changed", limit: 5 },
  { heading: "How it was verified", limit: 3 },
  { heading: "Limitations", limit: 3 },
];

/** FINAL's optional closing section (TR-263): the owner's rulings after approval, the costliest five, then "N more in the ticket". */
export const FINAL_RULINGS = { heading: "Rulings", limit: 5 };

/** Records the plugin writes (or owners write) when it had to correct the workflow. */
const CORRECTION_RECORDS = ["DELIVERY-ENDED", "NO-PLAN"];

const STATUS_ORDER = ["Queued", "Planning", "In Progress", "Awaiting acceptance", "Done"];
const PAST_PLANNING = new Set(["In Progress", "Awaiting acceptance", "Done"]);
const BULLET = /^\s*(?:[-*+]|\d+[.)])\s+/;
// The line that closes a cut FINAL section ("3 more in the ticket", `templates/final.md`): not one of its bullets.
const MORE_IN_TICKET = /^\s*(?:[-*+]|\d+[.)])\s+\d+ more in the ticket/i;

/** A FINAL section's bullets against its limit: the revision line and a closing "N more in the ticket" do not count. */
function countedBullets(lines: readonly string[]): number {
  return lines.filter((line) => BULLET.test(line) && !MORE_IN_TICKET.test(line) && !/^\s*Revision:/i.test(line)).length;
}

/** The notes' records: a block opens at a line that starts with a capitalised word of three letters or more. */
function records(notes: string): string[] {
  return notes
    .split(/\n(?=[A-Z][A-Z-]{2,}\b)/)
    .map((block) => block.trim())
    .filter((block) => block !== "");
}

/** A markdown body split at `## ` headings: heading → the lines under it. */
function sectionsOf(body: string): { heading: string; lines: string[] }[] {
  const sections: { heading: string; lines: string[] }[] = [];
  body.split("\n").forEach((line) => {
    const heading = /^#{1,3}\s+(.+?)\s*#*$/.exec(line);
    if (heading !== null) sections.push({ heading: (heading[1] ?? "").trim(), lines: [] });
    else sections[sections.length - 1]?.lines.push(line);
  });
  return sections;
}

/** How many bullets a section has; its non-empty lines when it has none (Goal and Size are lines). */
function sizeOf(lines: string[]): number {
  const filled = lines.filter((line) => line.trim() !== "" && !/^\s*<!--/.test(line));
  const bullets = filled.filter((line) => BULLET.test(line)).length;
  return bullets > 0 ? bullets : filled.length;
}

function planViolations(plan: string): ConformanceViolation[] {
  const found: ConformanceViolation[] = [];
  const sections = sectionsOf(plan);
  PLAN_HEADINGS.forEach(({ heading, limit, optional }) => {
    const section = sections.find((candidate) => candidate.heading.toLowerCase() === heading.toLowerCase());
    if (section === undefined) {
      if (optional === true) return;
      found.push({ kind: "plan-section-missing", detail: `the plan has no "${heading}" section` });
      return;
    }
    const size = sizeOf(section.lines);
    if (size > limit) found.push({ kind: "plan-over-limit", detail: `"${heading}" has ${size} (limit ${limit})` });
  });
  // The template sections present, in the order written: their ranks never go down.
  const ranks = sections.flatMap((section) => {
    const known = PLAN_HEADINGS.find(({ heading }) => heading.toLowerCase() === section.heading.toLowerCase());
    return known === undefined ? [] : [known.rank];
  });
  if (ranks.some((rank, position) => position > 0 && rank < (ranks[position - 1] ?? 0))) {
    found.push({ kind: "plan-section-order", detail: "the plan's sections are not in the template's order" });
  }
  return found;
}

function finalViolations(finalText: string): ConformanceViolation[] {
  const found: ConformanceViolation[] = [];
  // The marker comment and the "FINAL <time>" line are not part of any section.
  const sections = sectionsOf(finalText);
  FINAL_HEADINGS.forEach(({ heading, limit }) => {
    const section = sections.find((candidate) => candidate.heading.toLowerCase() === heading.toLowerCase());
    if (section === undefined) {
      found.push({ kind: "final-section-missing", detail: `the FINAL has no "${heading}" section` });
      return;
    }
    const bullets = countedBullets(section.lines);
    if (bullets > limit) found.push({ kind: "final-over-limit", detail: `"${heading}" has ${bullets} bullets (limit ${limit})` });
  });
  const rulings = sections.find((candidate) => candidate.heading.toLowerCase() === FINAL_RULINGS.heading.toLowerCase());
  const rulingBullets = countedBullets(rulings?.lines ?? []);
  if (rulingBullets > FINAL_RULINGS.limit) found.push({ kind: "final-over-limit", detail: `"${FINAL_RULINGS.heading}" has ${rulingBullets} bullets (limit ${FINAL_RULINGS.limit})` });
  return found;
}

function statusViolations(options: ConformanceOptions, trivial: boolean): ConformanceViolation[] {
  const found: ConformanceViolation[] = [];
  let rank = 0;
  (options.transitions ?? []).forEach((transition) => {
    const next = STATUS_ORDER.indexOf(transition.to);
    if (next < 0) return;
    // Past Planning straight from Queued skips the plan (trivial work may).
    if (next >= 2 && rank < 1 && !trivial) {
      found.push({ kind: "status-skip", detail: `${transition.to} at ${transition.at} straight from ${STATUS_ORDER[rank]}, no Planning` });
    }
    // Back to In Progress is allowed (changes requested, a question at delivery); any other step back, or a move out of Done, is not.
    if ((next < rank && !(transition.to === "In Progress" && rank >= 3)) || (rank === 4 && next !== 4)) {
      found.push({ kind: "status-order", detail: `${transition.to} at ${transition.at} after ${STATUS_ORDER[rank]}` });
    }
    rank = next;
  });
  return found;
}

/**
 * The approval gate's breaches (TR-263): building before the plan was approved (In Progress before the
 * first approval, or the plugin's NO-APPROVAL), a plan approval asked again without a surprise
 * (APPROVAL-REPEATED), and a blocking question after approval without one (BLOCKING-AFTER-APPROVAL).
 */
function approvalGateViolations(notes: string[], approvedAt: string | null, inProgressAt: string | null, exempt: boolean): ConformanceViolation[] {
  const found: ConformanceViolation[] = [];
  const count = (name: string) => notes.filter((record) => new RegExp(`^${name}\\b`).test(record)).length;
  const building = approvedAt === null || inProgressAt === null ? Number.NaN : Date.parse(inProgressAt) - Date.parse(approvedAt);
  if (!exempt && building < 0) found.push({ kind: "build-before-approval", detail: `In Progress at ${inProgressAt} before the approval at ${approvedAt}` });
  const plural = (n: number, name: string) => `${n} ${name} record${n === 1 ? "" : "s"}`;
  const noApproval = count("NO-APPROVAL");
  if (noApproval > 0) found.push({ kind: "build-before-approval", detail: plural(noApproval, "NO-APPROVAL") });
  const repeated = count("APPROVAL-REPEATED");
  if (repeated > 0) found.push({ kind: "approval-repeated", detail: plural(repeated, "APPROVAL-REPEATED") });
  const blocking = count("BLOCKING-AFTER-APPROVAL");
  if (blocking > 0) found.push({ kind: "blocking-after-approval", detail: plural(blocking, "BLOCKING-AFTER-APPROVAL") });
  return found;
}

/** What is wrong with a ticket's trail, in the order the workflow would have caught it. A clean delivered ticket gives `[]`. */
export function conformanceViolations(ticketText: string, options: ConformanceOptions = {}): ConformanceViolation[] {
  // The parser checks the id against the file name, which the caller may not have: take it from the text.
  const id = /^id:\s*"([^"]+)"/m.exec(ticketText)?.[1] ?? "ticket";
  const parsed = parseTicket(ticketText, `${id}.md`);
  if (!parsed.ok) return [{ kind: "unreadable", detail: "the ticket file does not parse" }];
  const ticket = parsed.ticket;
  const found: ConformanceViolation[] = [];
  // The highest label counts: a ticket raised from trivial is checked at its new level.
  const level = ticketLevel(ticket.labels);
  const prototype = ticketStage(ticket) === "prototype";
  const skipsPlan = level === "trivial" || prototype;
  const notes = records(ticket.notes);
  const startedBuilding = PAST_PLANNING.has(ticket.status);
  const delivered = ticket.status === "Awaiting acceptance" || ticket.status === "Done";

  found.push(...statusViolations(options, skipsPlan));

  // A reopened round or an investigation is worked as low whatever the ticket was rated: no plan up
  // front and no approval is asked (buildGap, the light page).
  const asLow = reopenRound(ticket.notes) > 1 || isInvestigation(ticket.labels) || isShape(ticket.labels);
  if (startedBuilding && !skipsPlan && !asLow && ticket.plan.trim() === "") {
    found.push({ kind: "no-plan", detail: `${ticket.status} with no plan` });
  } else if (ticket.plan.trim() !== "" && !skipsPlan) {
    found.push(...planViolations(ticket.plan));
  }

  // An APPROVAL record or the user's Approve on the scope-approval card (TR-263).
  const approvals = planAnswerRecords(ticket.notes).filter((record) => record.kind === "approved");
  const inProgressAt = options.transitions?.find((transition) => transition.to === "In Progress")?.at;
  if (startedBuilding && approvals.length === 0 && !skipsPlan && !asLow) {
    found.push({ kind: "no-approval", detail: `In Progress${inProgressAt === undefined ? "" : ` at ${inProgressAt}`} with no APPROVAL` });
  }
  found.push(...approvalGateViolations(notes, approvals[0]?.at ?? null, inProgressAt ?? null, prototype || isLightLevel(level) || asLow));

  if (delivered) {
    const evidence = notes.filter((record) => /^EVIDENCE\b/.test(record)).pop();
    if (prototype) {
      const current = parseEvidence(ticket.notes, "prototype");
      if (!current?.checks.some(({ command, result }) => command && result)) found.push({ kind: "evidence-check", detail: "no current check with its result" });
    } else if (evidence === undefined) {
      found.push({ kind: "evidence-check", detail: "no EVIDENCE record" });
    } else {
      if (!/^\s*(?:[-*]\s*)?checks?\s*:/im.test(evidence)) found.push({ kind: "evidence-check", detail: "EVIDENCE has no check: line" });
      if (!/^\s*(?:[-*]\s*)?review\s*:/im.test(evidence)) found.push({ kind: "evidence-review", detail: "EVIDENCE has no review: line" });
    }
    if (ticket.finalSummary.trim() === "") found.push({ kind: "no-final", detail: `${ticket.status} with no FINAL` });
    else if (!prototype) found.push(...finalViolations(ticket.finalSummary));
  }

  CORRECTION_RECORDS.forEach((name) => {
    const count = notes.filter((record) => record.startsWith(name)).length;
    if (count > 0) found.push({ kind: "plugin-correction", detail: `${count} ${name} record${count === 1 ? "" : "s"}` });
  });
  const heldBack = notes.filter((record) => !/^(?:EXECUTION|MILESTONE|ANSWER|DECISION)\b/.test(record) && /held back/i.test(record)).length;
  if (heldBack > 0) found.push({ kind: "plugin-correction", detail: `${heldBack} record${heldBack === 1 ? "" : "s"} saying a question was held back` });
  if ((options.nudges ?? 0) > 0) found.push({ kind: "plugin-correction", detail: `${options.nudges} nudge${options.nudges === 1 ? "" : "s"} from the plugin` });
  return found;
}
