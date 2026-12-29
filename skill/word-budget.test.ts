/**
 * What agents read is kept short on purpose: an owner once read about 9,600 words before its first
 * command, and rules in the text were still missed. Each page has a budget here, so growth is a
 * visible choice (raise the number in the same change, with the reason in its commit), and the
 * pages a trivial or low owner reads before its first command have one budget in all: their sum at
 * the last rewrite plus 10%.
 * History (which ticket added a rule) lives in the tracker, never in this text.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { ROLES, startPages } from "../tools/start-reads-parse.ts";

const SKILL = import.meta.dirname;

/** Words as `wc -w` counts them. */
function words(page: string): number {
  return readFileSync(join(SKILL, page), "utf8").split(/\s+/).filter((word) => word !== "").length;
}

function pages(directory = SKILL): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return pages(path);
    return name.endsWith(".md") ? [relative(SKILL, path)] : [];
  });
}

const BUDGETS: Record<string, number> = {
  "SKILL.md": 470,
  "roles/owner.md": 909,
  "roles/manager.md": 1562,
  "roles/reviewer.md": 1180,
  "roles/implementer.md": 600,
  "roles/researcher.md": 520,
  "levels/light.md": 303,
  "levels/prototype.md": 400,
  "levels/medium.md": 416,
  "levels/high.md": 550,
  "levels/shape.md": 540,
  "levels/spec-task.md": 300,
  "phases/build.md": 467,
  "phases/review.md": 552,
  "phases/delivery.md": 754,
  "phases/accept.md": 875,
  "reference/formats.md": 740,
  "reference/images.md": 823,
  "reference/several-questions.md": 414,
  "reference/shell.md": 350,
  "reference/shell-permissions.md": 170,
  "reference/review-later-round.md": 330,
  "reference/new-project.md": 255,
  "reference/tickets.md": 1540,
  "reference/paseo.md": 603,
  "reference/model-tiers.md": 288,
  "reference/actions.md": 678,
  "reference/follow-up.md": 341,
  "hosts/outside-paseo.md": 552,
  "templates/plan.md": 487,
  "templates/final.md": 239,
  "templates/definition-of-done.md": 378,
  "templates/brief.md": 237,
  "templates/spec.md": 225,
  "templates/shape-ticket.md": 115,
  "templates/handoff.md": 151,
  "templates/pull-request.md": 150,
  "templates/review-comment.md": 471,
  "templates/re-review-comment.md": 441,
  "templates/verdict-comment.md": 299,
  "reference/records.md": 1068,
  "reference/manager-cases.md": 386,
  "reference/investigation.md": 141,
};

/**
 * What a trivial or low owner reads before its first command, all it is told to: SKILL.md, its role,
 * shell.md, and what owner.md lists to read first (formats.md; owner.md holds the ticket commands it
 * needs first, so tickets.md waits for a step that needs it), then light.md as its first page.
 */
const LIGHT_OWNER_READS = ["SKILL.md", "roles/owner.md", "reference/shell.md", "reference/formats.md", "levels/light.md"];
const LIGHT_OWNER_BUDGET = 3_000;

/** What a Shape owner reads before its first command: the same pages, with shape.md as its level page. */
const SHAPE_OWNER_READS = ["SKILL.md", "roles/owner.md", "reference/shell.md", "reference/formats.md", "levels/shape.md"];

describe("word budgets", () => {
  it(`keep what a Shape owner reads first within ${LIGHT_OWNER_BUDGET} words`, () => {
    const total = SHAPE_OWNER_READS.reduce((sum, page) => sum + words(page), 0);
    expect(total).toBeLessThanOrEqual(LIGHT_OWNER_BUDGET);
  });

  it("give every page of the skill a budget", () => {
    expect(pages().sort()).toEqual(Object.keys(BUDGETS).sort());
  });

  it.each(Object.entries(BUDGETS))("keep %s within %i words", (page, budget) => {
    expect(words(page)).toBeLessThanOrEqual(budget);
  });

  it("count every page owner.md tells an owner to read before its first command", () => {
    const owner = readFileSync(join(SKILL, "roles/owner.md"), "utf8");
    const first = /Before your first command read only ([^;]+);/.exec(owner)?.[1] ?? "";
    const named = [...first.matchAll(/`([a-z/-]+\.md)`|\b(SKILL\.md)\b/g)].map((match) => match[1] ?? match[2]);
    expect(named.length).toBeGreaterThan(0);
    for (const page of named) expect(LIGHT_OWNER_READS).toContain(page);
  });

  it(`keep what a trivial or low owner reads first within ${LIGHT_OWNER_BUDGET} words`, () => {
    const total = LIGHT_OWNER_READS.reduce((sum, page) => sum + words(page), 0);
    expect(total).toBeLessThanOrEqual(LIGHT_OWNER_BUDGET);
  });
});

/**
 * What each role reads before its first command: the pages its role page's "Before your first command
 * read only …;" sentence names (the parser tools/start-reads.ts uses), summed, plus 5%. One line per
 * role; the sum at the last rewrite is in the comment. A role page with the sentence needs a line.
 */
const START_READ_BUDGETS: Record<string, number> = {
  implementer: 969, // 923
  reviewer: 1561, // 1486
  researcher: 884, // 842
  owner: 2492, // 2373
  manager: 4685, // 4461
};

function startRead(role: string): number {
  const named = startPages(role, readFileSync(join(SKILL, "roles", `${role}.md`), "utf8")) ?? [];
  return named.reduce((sum, page) => sum + words(page), 0);
}

describe("start-read budgets", () => {
  it("give every role page with a read-first sentence a line", () => {
    const withSentence = ROLES.filter((role) => startPages(role, readFileSync(join(SKILL, "roles", `${role}.md`), "utf8")) !== undefined);
    expect(Object.keys(START_READ_BUDGETS).sort()).toEqual(withSentence.sort());
  });

  it.each(Object.entries(START_READ_BUDGETS))("keep what the %s reads first within %i words", (role, budget) => {
    expect(startRead(role)).toBeGreaterThan(0);
    expect(startRead(role)).toBeLessThanOrEqual(budget);
  });
});

/** The neutral example prefixes the text may use (`SH-012`, `NA-14`); any other id is a real ticket. */
const EXAMPLE_PREFIXES = new Set(["SH", "NA"]);

/** The history a text names: real ticket ids (not the example prefixes) and numbered decisions, in any case. */
function historyIn(text: string): string[] {
  const tickets = [...text.matchAll(/\b([A-Z][A-Z0-9]*)-\d+\b/g)].map((match) => match[0]).filter((id) => !EXAMPLE_PREFIXES.has(id.split("-")[0] ?? ""));
  const decisions = [...text.matchAll(/\bdecisions? \d+/gi)].map((match) => match[0]);
  return [...tickets, ...decisions];
}

describe("no history in the skill", () => {
  it.each(pages())("%s names no ticket number and no numbered decision", (page) => {
    expect(historyIn(readFileSync(join(SKILL, page), "utf8"))).toEqual([]);
  });

  it("would catch a real ticket number and a numbered decision, however it is written", () => {
    expect(historyIn("the plugin holds it (TR-146), as SH-012 and NA-14 show; Decision 53 and decisions 7")).toEqual(["TR-146", "Decision 53", "decisions 7"]);
  });
});

/**
 * The plugin's messages (templates/messages/): what happened, what to do and where the rule lives,
 * in a few lines. A message for a rule the plugin enforces carries that rule in full. Each has a budget
 * here, its leading comment included, so growth is a visible choice.
 */
const MESSAGES = join(SKILL, "..", "templates", "messages");
const MESSAGE_BUDGETS: Record<string, number> = {
  "accept-fresh-owner.md": 86,
  "accept-question-refused.md": 77,
  "accept-unfinished.md": 133,
  "accept.md": 58,
  "accepting-too-early.md": 73,
  "after-done.md": 78,
  "answer.md": 18,
  "approval-repeated.md": 152,
  "carried-questions.md": 145,
  "catch-up.md": 94,
  "compact-instructions.md": 60,
  "crash-recovery.md": 109,
  "decision-correction.md": 52,
  "decision-held.md": 133,
  "delivery-missing.md": 67,
  "delivery-with-open-question.md": 95,
  "dependency-cleared.md": 95,
  "evidence-missing.md": 70,
  "handoff-request.md": 69,
  "headroom-recovered.md": 39,
  "interrupted.md": 110,
  "manager-compact-instructions.md": 100,
  "manager-compact-request.md": 83,
  "manager-handoff-request.md": 124,
  "manager-opening.md": 77,
  "manager-queue-restart.md": 111,
  "manager-reload.md": 68,
  "manager-restart.md": 59,
  "manager-resumed.md": 90,
  "new-project.md": 58,
  "new-prototype.md": 62,
  "no-approval.md": 117,
  "no-plan.md": 134,
  "nudge.md": 63,
  "owner-slot-freed.md": 91,
  "pause.md": 131,
  "permission-denied.md": 136,
  "plan-changes.md": 87,
  "plan-lint.md": 149,
  "plan-without-mockups.md": 117,
  "planning-question.md": 68,
  "question-dismissed.md": 57,
  "queue-idle.md": 94,
  "recount.md": 129,
  "relaunch-owner.md": 135,
  "reload.md": 72,
  "request-changes.md": 117,
  "spec-change.md": 84,
  "step-accept.md": 54,
  "step-build.md": 56,
  "step-delivery.md": 63,
  "step-level.md": 44,
  "step-prototype.md": 45,
  "step-review.md": 59,
  "step-shape.md": 45,
  "step-spec-task.md": 49,
  "subagent-crashed.md": 101,
  "subagent-question-gated.md": 112,
  "subagent-report.md": 33,
  "ticket-done.md": 71,
  "ticket-queued.md": 68,
  "ticket-reopened.md": 73,
  "unlabelled-agent.md": 100,
  "unparked-held.md": 94,
};

describe("message word budgets", () => {
  it("give every message a budget", () => {
    expect(readdirSync(MESSAGES).filter((name) => name.endsWith(".md")).sort()).toEqual(Object.keys(MESSAGE_BUDGETS).sort());
  });

  it.each(Object.entries(MESSAGE_BUDGETS))("keep %s within %i words", (name, budget) => {
    expect(words(relative(SKILL, join(MESSAGES, name)))).toBeLessThanOrEqual(budget);
  });
});
