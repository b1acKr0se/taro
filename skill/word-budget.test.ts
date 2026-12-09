/**
 * What agents read is kept short on purpose: an owner once read about 9,600 words before its first
 * command, and rules in the text were still missed. Each page has a budget here, so growth is a
 * visible choice (raise the number in the same change, with the reason in its commit), and the
 * pages a trivial or low owner reads before its first command stay under 3,000 words in all.
 * History (which ticket added a rule) lives in the tracker, never in this text.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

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
  "SKILL.md": 540,
  "roles/owner.md": 1040,
  "roles/manager.md": 2050,
  "roles/reviewer.md": 1280,
  "roles/implementer.md": 370,
  "roles/researcher.md": 300,
  "levels/light.md": 300,
  "levels/medium.md": 470,
  "levels/high.md": 545,
  "levels/shape.md": 260,
  "levels/spec-task.md": 300,
  "phases/build.md": 470,
  "phases/review.md": 630,
  "phases/delivery.md": 1060,
  "phases/accept.md": 780,
  "reference/formats.md": 730,
  "reference/images.md": 450,
  "reference/several-questions.md": 330,
  "reference/shell.md": 480,
  "reference/new-project.md": 260,
  "reference/tickets.md": 2360,
  "reference/paseo.md": 460,
  "reference/model-tiers.md": 280,
  "reference/actions.md": 360,
  "reference/follow-up.md": 350,
  "hosts/outside-paseo.md": 750,
  "templates/plan.md": 465,
  "templates/final.md": 225,
  "templates/definition-of-done.md": 480,
  "templates/brief.md": 240,
  "templates/spec.md": 200,
  "templates/shape-ticket.md": 120,
  "templates/handoff.md": 150,
  "templates/pull-request.md": 150,
  "templates/review-comment.md": 460,
  "templates/re-review-comment.md": 415,
  "templates/verdict-comment.md": 300,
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
  "accept-fresh-owner.md": 90,
  "accept-question-refused.md": 91,
  "accept-unfinished.md": 139,
  "accept.md": 61,
  "accepting-too-early.md": 76,
  "after-done.md": 77,
  "answer.md": 19,
  "approval-repeated.md": 173,
  "carried-questions.md": 152,
  "catch-up.md": 98,
  "compact-instructions.md": 65,
  "crash-recovery.md": 114,
  "decision-correction.md": 54,
  "decision-held.md": 140,
  "delivery-missing.md": 70,
  "delivery-with-open-question.md": 101,
  "dependency-cleared.md": 119,
  "evidence-missing.md": 73,
  "handoff-request.md": 72,
  "headroom-recovered.md": 41,
  "interrupted.md": 115,
  "manager-compact-instructions.md": 105,
  "manager-compact-request.md": 87,
  "manager-handoff-request.md": 130,
  "manager-opening.md": 81,
  "manager-queue-restart.md": 124,
  "manager-reload.md": 71,
  "manager-restart.md": 62,
  "manager-resumed.md": 95,
  "new-project.md": 61,
  "no-approval.md": 123,
  "no-plan.md": 140,
  "nudge.md": 66,
  "owner-slot-freed.md": 115,
  "pause.md": 137,
  "permission-denied.md": 142,
  "plan-changes.md": 91,
  "plan-lint.md": 156,
  "plan-without-mockups.md": 123,
  "planning-question.md": 71,
  "question-dismissed.md": 60,
  "queue-idle.md": 117,
  "recount.md": 135,
  "relaunch-owner.md": 141,
  "reload.md": 77,
  "request-changes.md": 123,
  "spec-change.md": 88,
  "step-accept.md": 61,
  "step-build.md": 64,
  "step-delivery.md": 72,
  "step-level.md": 54,
  "step-review.md": 68,
  "step-shape.md": 54,
  "step-spec-task.md": 59,
  "subagent-crashed.md": 106,
  "subagent-question-gated.md": 117,
  "subagent-report.md": 35,
  "ticket-done.md": 74,
  "ticket-queued.md": 90,
  "ticket-reopened.md": 77,
  "unlabelled-agent.md": 111,
  "unparked-held.md": 98,
};

describe("message word budgets", () => {
  it("give every message a budget", () => {
    expect(readdirSync(MESSAGES).filter((name) => name.endsWith(".md")).sort()).toEqual(Object.keys(MESSAGE_BUDGETS).sort());
  });

  it.each(Object.entries(MESSAGE_BUDGETS))("keep %s within %i words", (name, budget) => {
    expect(words(relative(SKILL, join(MESSAGES, name)))).toBeLessThanOrEqual(budget);
  });
});
