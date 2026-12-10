/**
 * A rule that leaves the pages a role reads first is never read unless the step that needs it points
 * to it. Each entry names the rule's text on the page it lives on now and the text that points to it
 * from the page and step that needs it; the test fails when either string is gone (whitespace and
 * line breaks do not count). Add an entry in the same change that moves a rule.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SKILL = import.meta.dirname;

interface MovedRule {
  rule: string;
  livesIn: string;
  pointer: string;
  pointedFrom: string;
}

const SUBAGENTS = ["roles/implementer.md", "roles/reviewer.md", "roles/researcher.md"];

/** The five SKILL.md rules a subagent needs, carried in each subagent's role page instead of a read of SKILL.md. */
const SUBAGENT_RULES: { skillText: string; pageText: string }[] = [
  { skillText: "change them only with `taro ticket`", pageText: "change\n  them only with `taro ticket`" },
  { skillText: "never your provider's built-in subagents", pageText: "Never use your provider's built-in subagents" },
  { skillText: "Never push to the base branch, merge without the user's acceptance, deploy, or delete work that has not landed", pageText: "Never push to the base branch, merge, deploy, or delete work that has not landed" },
  { skillText: "Write shell commands that need no approval", pageText: "Write shell commands that need no approval" },
  { skillText: "Write as if the repository were public", pageText: "Write as if the repository were public" },
];

const MOVED: MovedRule[] = [
  ...SUBAGENTS.flatMap((page) =>
    SUBAGENT_RULES.map((entry) => ({ rule: entry.skillText, livesIn: "SKILL.md", pointer: entry.pageText, pointedFrom: page })),
  ),
  ...["roles/implementer.md", "roles/researcher.md"].map((page) => ({ rule: "## Decision block", livesIn: "reference/formats.md", pointer: "`reference/formats.md`, \"Decision block\"", pointedFrom: page })),
  ...SUBAGENTS.map((page) => ({ rule: "A subagent reads those two pages first and not SKILL.md or formats.md", livesIn: "reference/paseo.md", pointer: "SKILL.md and `reference/formats.md` are not for you", pointedFrom: page })),
  { rule: "In bypass mode the plugin answers some asks by fixed rules", livesIn: "reference/shell-permissions.md", pointer: "`reference/shell-permissions.md`", pointedFrom: "reference/shell.md" },
  { rule: "| Waits for the user |", livesIn: "reference/shell-permissions.md", pointer: "the PERMISSION record it writes: `reference/shell-permissions.md`", pointedFrom: "reference/shell.md" },
  { rule: "Do a **full re-review** of the whole branch", livesIn: "reference/review-later-round.md", pointer: "read `reference/review-later-round.md`", pointedFrom: "roles/reviewer.md" },
  { rule: "rerun it with `taro check --again -- <command>`", livesIn: "reference/review-later-round.md", pointer: "`reference/review-later-round.md`", pointedFrom: "roles/reviewer.md" },
  { rule: "`done: <n> closed, <n> still open, <n> new`", livesIn: "reference/review-later-round.md", pointer: "After a later round: `reference/review-later-round.md`", pointedFrom: "roles/reviewer.md" },
];

function text(page: string): string {
  return readFileSync(join(SKILL, page), "utf8").replace(/\s+/g, " ");
}
const squash = (value: string) => value.replace(/\s+/g, " ");

describe("moved rules", () => {
  it.each(MOVED.map((entry) => [`${entry.rule} (${entry.livesIn}) from ${entry.pointedFrom}`, entry] as const))("%s", (_name, entry) => {
    expect(text(entry.livesIn), `rule gone from ${entry.livesIn}`).toContain(squash(entry.rule));
    expect(text(entry.pointedFrom), `pointer gone from ${entry.pointedFrom}`).toContain(squash(entry.pointer));
  });
});
