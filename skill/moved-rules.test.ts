/**
 * A rule that leaves the pages a role reads first is never read unless the step that needs it points
 * to it. Each entry names the rule's text on the page it lives on now and the text that points to it
 * from the page and step that needs it; the test fails when either string is gone (whitespace and
 * line breaks do not count). Paths are from the repository root. Add an entry in the same change
 * that moves a rule.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..");

function folded(file: string): string {
  return readFileSync(join(ROOT, file), "utf8").replace(/\s+/g, " ");
}

interface MovedRule {
  rule: string;
  livesIn: string;
  pointer: string;
  pointedFrom: string;
}

const SUBAGENTS = ["skill/roles/implementer.md", "skill/roles/reviewer.md", "skill/roles/researcher.md"];

/** The five SKILL.md rules a subagent needs, carried in each subagent's role page instead of a read of SKILL.md. */
const SUBAGENT_RULES: { skillText: string; pageText: string }[] = [
  { skillText: "change them only with `taro ticket`", pageText: "change them only with `taro ticket`" },
  { skillText: "never your provider's built-in subagents", pageText: "Never use your provider's built-in subagents" },
  { skillText: "Never push to the base branch, merge without the user's acceptance, deploy, or delete work that has not landed", pageText: "Never push to the base branch, merge, deploy, or delete work that has not landed" },
  { skillText: "Write shell commands that need no approval", pageText: "Write shell commands that need no approval" },
  { skillText: "Write as if the repository were public", pageText: "Write as if the repository were public" },
];

const MOVED_RULES: MovedRule[] = [
  ...SUBAGENTS.flatMap((page) =>
    SUBAGENT_RULES.map((entry) => ({ rule: entry.skillText, livesIn: "skill/SKILL.md", pointer: entry.pageText, pointedFrom: page })),
  ),
  ...["skill/roles/implementer.md", "skill/roles/researcher.md"].map((page) => ({ rule: "## Decision block", livesIn: "skill/reference/formats.md", pointer: "`reference/formats.md`, \"Decision block\"", pointedFrom: page })),
  ...SUBAGENTS.map((page) => ({ rule: "A subagent reads those two pages first and not SKILL.md or formats.md", livesIn: "skill/reference/paseo.md", pointer: "SKILL.md and `reference/formats.md` are not for you", pointedFrom: page })),
  { rule: "In bypass mode the plugin answers some asks by fixed rules", livesIn: "skill/reference/shell-permissions.md", pointer: "`reference/shell-permissions.md`", pointedFrom: "skill/reference/shell.md" },
  { rule: "| Waits for the user |", livesIn: "skill/reference/shell-permissions.md", pointer: "the PERMISSION record it writes: `reference/shell-permissions.md`", pointedFrom: "skill/reference/shell.md" },
  { rule: "Do a **full re-review** of the whole branch", livesIn: "skill/reference/review-later-round.md", pointer: "read `reference/review-later-round.md`", pointedFrom: "skill/roles/reviewer.md" },
  { rule: "rerun it with `taro check --again -- <command>`", livesIn: "skill/reference/review-later-round.md", pointer: "`reference/review-later-round.md`", pointedFrom: "skill/roles/reviewer.md" },
  { rule: "`done: <n> closed, <n> still open, <n> new`", livesIn: "skill/reference/review-later-round.md", pointer: "After a later round: `reference/review-later-round.md`", pointedFrom: "skill/roles/reviewer.md" },
  { rule: "the latest review's bottom line in quotes", livesIn: "skill/reference/records.md", pointer: "`reference/records.md`, REVIEW", pointedFrom: "skill/phases/review.md" },
  { rule: "Accept is refused until the record is complete", livesIn: "skill/reference/records.md", pointer: "`reference/records.md`, EVIDENCE", pointedFrom: "skill/phases/delivery.md" },
  { rule: "`reference/records.md`, EVIDENCE", livesIn: "skill/reference/images.md", pointer: "`reference/records.md`, EVIDENCE", pointedFrom: "skill/reference/images.md" },
  { rule: "format: {{skill}}/reference/records.md", livesIn: "templates/messages/evidence-missing.md", pointer: "{{skill}}/reference/records.md", pointedFrom: "templates/messages/evidence-missing.md" },
  { rule: "which record, what was wrong, what is right", livesIn: "skill/reference/tickets.md", pointer: "`reference/records.md`", pointedFrom: "skill/reference/tickets.md" },
  { rule: "`taro ticket edit` refuses an agent's ACCEPTED or ACCEPT-HANDOFF", livesIn: "skill/reference/records.md", pointer: "`reference/records.md` for a record you do not know", pointedFrom: "skill/roles/manager.md" },
  { rule: "write a HANDOFF, and you are archived", livesIn: "skill/reference/records.md", pointer: "`reference/records.md`; read it when you write one of those or meet one you do not know", pointedFrom: "skill/reference/tickets.md" },
  { rule: "A ROUND-CLOSED record: the ticket is Done again with nothing merged", livesIn: "skill/reference/manager-cases.md", pointer: "reference/manager-cases.md says (Reopened tickets)", pointedFrom: "templates/messages/ticket-reopened.md" },
  { rule: "Create one `spec-task` ticket per `## Task <n>`", livesIn: "skill/reference/manager-cases.md", pointer: "follow \"A brand new project\" in reference/manager-cases.md", pointedFrom: "templates/messages/after-done.md" },
  { rule: "append a SPEC-AMENDED record to it and message the owners of affected tasks", livesIn: "skill/reference/manager-cases.md", pointer: "It also covers the user's feedback", pointedFrom: "skill/roles/manager.md" },
  { rule: "A **reopened round** starts at a REOPENED record", livesIn: "skill/reference/investigation.md", pointer: "`reference/investigation.md` says how it differs", pointedFrom: "skill/roles/owner.md" },
  { rule: "An **investigation** (`investigation` label) writes no code and opens no PR", livesIn: "skill/reference/investigation.md", pointer: "write findings, not code (`reference/investigation.md`)", pointedFrom: "skill/levels/light.md" },
  { rule: "append a HOLD record with the reason and tell the user, and a RELEASE record when the reason is gone", livesIn: "skill/roles/manager.md", pointer: "HOLD it (roles/manager.md, step 11)", pointedFrom: "templates/messages/queue-idle.md" },
  { rule: "append a HOLD record with the reason and tell the user, and a RELEASE record when the reason is gone", livesIn: "skill/roles/manager.md", pointer: "HOLD it (roles/manager.md, step 11)", pointedFrom: "templates/messages/dependency-cleared.md" },
];

describe("moved rules", () => {
  it.each(MOVED_RULES.map((entry) => [`${entry.rule.slice(0, 60)} (${entry.livesIn}) from ${entry.pointedFrom}`, entry] as const))("%s", (_label, entry) => {
    expect(folded(entry.livesIn), `rule gone from ${entry.livesIn}`).toContain(entry.rule.replace(/\s+/g, " "));
    expect(folded(entry.pointedFrom), `pointer gone from ${entry.pointedFrom}`).toContain(entry.pointer.replace(/\s+/g, " "));
  });
});
