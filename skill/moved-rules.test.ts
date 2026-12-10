/**
 * A rule moved off the page an agent reads at its start must stay readable on its new page, and the
 * step that needs it must still point there: otherwise the rule is never read. Each entry names the
 * rule's text, the page it lives on now, the pointer string and the page (and step) that holds it.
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

const MOVED_RULES: MovedRule[] = [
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
  it.each(MOVED_RULES.map((entry) => [entry.rule.slice(0, 60), entry] as const))("%s is on its page and pointed to", (_label, entry) => {
    expect(folded(entry.livesIn)).toContain(entry.rule.replace(/\s+/g, " "));
    expect(folded(entry.pointedFrom)).toContain(entry.pointer.replace(/\s+/g, " "));
  });
});
