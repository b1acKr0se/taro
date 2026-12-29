/**
 * The strings the plugin parses or sends, kept on the page that holds them, and the placeholder set
 * of every page and message. The plugin's parser tests use their own fixtures, so they still pass when
 * a page loses one of these; this test fails instead. Change a string here only together with the
 * code that reads it. A copy of one of these strings on another page is not listed: a rule has one
 * home, and other pages point to it.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..");

function read(file: string): string {
  return readFileSync(join(ROOT, file), "utf8");
}

/** Each file and the strings it must keep (the plugin parses, sends or cites them). */
const KEPT: Record<string, string[]> = {
  "skill/reference/formats.md": [
    "<state>: <one short line>",
    "`working`", "`waiting`", "`blocked`", "`done`", "`failed`",
    "```decision", "id:", "question:", "why:", "blocking:", "options:", "label:", "prompt:",
    "consequence:", "recommended:", "reason:", "default:", "surprise:", "status: withdrawn", "images:",
    "`scope-approval`", "`child-breakdown`", "`review-dispute`",
  ],
  "skill/reference/several-questions.md": ["questions:", "header:", "<header>: <option prompt>"],
  "skill/reference/tickets.md": [
    "DISPATCH-INTENT", "EXECUTION", "APPROVAL", "SPEC-AMENDED", "MILESTONE", "HANDOFF", "HOLD", "RELEASE",
    "REVIEW", "EVIDENCE", "PR-TEMPLATE", "FOLLOW-UP", "FINAL", "ACCEPTANCE", "NOT-MERGED", "RULING", "ESCAPE",
    "CORRECTION", "review-head:", "merge: merged", "merge: not merged —", "merge: none",
    "date -u +%Y-%m-%dT%H:%MZ", "## When a command fails", "## Records", "## Commands"],
  "skill/reference/records.md": [
    "PAUSE-REQUESTED", "SCOPE-CHANGE", "QUEUE-WAKE", "OWNER-STARTED", "DELIVERY-ENDED", "ACCEPTED", "ANSWER",
    "NO-PLAN", "NO-APPROVAL", "APPROVAL-REPEATED", "check:", "review:", "ux:", "coverage:",
    "screenshots: none — nothing drawn:", "verdict: clean", "findings:", "## Records the plugin writes", "## EVIDENCE"],
  "skill/templates/plan.md": [
    "## Goal", "## Summary", "## Choices I made", "## What you'll see", "## Out of scope", "## Parts",
    "## Risks", "## How I'll prove it", "## Size", "— default:", "— depends on:",
  ],
  "skill/templates/final.md": [
    "FINAL <ISO timestamp>", "## What changed", "## How it was verified", "## Limitations", "## Rulings", "Revision:",
  ],
  "skill/templates/handoff.md": [
    "HANDOFF <ISO timestamp>", "- Phase:", "- Done so far:", "- Open threads:", "- Decisions and approvals:",
    "- Subagents in flight:", "- Checkout:", "- Next step:",
  ],
  "skill/templates/definition-of-done.md": [
    "## Owns", "## Interfaces", "Provide:", "Use:", "## Tests required", "## Review Focus", "(shared:",
  ],
  "skill/levels/high.md": ["— default:", "— depends on:", "REVIEW <time> — plan review by"],
  "skill/levels/medium.md": ["## The approval"],
  "skill/levels/prototype.md": [],
  "skill/levels/shape.md": ["# Shape tickets"],
  "skill/roles/owner.md": ["Before your first command read only", "## After approval"],
  "skill/phases/review.md": ["verdict: clean", "findings:"],
  "skill/phases/delivery.md": ["## The branch", "## The records", "done: ", "waiting: acceptance of"],
  "skill/phases/accept.md": ["**Pull request**", "**Local branch**"],
  "skill/reference/images.md": ["## Plan mockups", "## Screenshots"],
  "skill/reference/paseo.md": ["## A subagent (task owner only)", "## A task owner (manager only)"],
  "skill/reference/manager-cases.md": ["## A brand new project", "## Reopened tickets"],
  "templates/permission-rules.md": [
    "- root:", "- home:", "- working-directory:", "- system:", "- top-level:", "- unguarded-variable:",
  ],
  "templates/suggestions.md": [" :: "],
  "templates/messages/delivery-missing.md": ["phases/delivery.md, The records"],
  "templates/messages/no-approval.md": ["levels/medium.md, The approval"],
  "templates/messages/unlabelled-agent.md": ["reference/paseo.md", "A subagent"],
  "templates/messages/step-delivery.md": ["verdict: clean"],
  "templates/messages/after-done.md": ["A brand new project", "reference/manager-cases.md"],
  "templates/messages/ticket-reopened.md": ["reference/manager-cases.md", "Reopened tickets"],
};

/** Every page and template, with the placeholders the plugin fills in it. */
const PLACEHOLDERS: Record<string, string[]> = {
  "skill/SKILL.md": [],
  "skill/hosts/outside-paseo.md": [],
  "skill/levels/high.md": [],
  "skill/levels/light.md": [],
  "skill/levels/medium.md": [],
  "skill/levels/prototype.md": [],
  "skill/levels/shape.md": [],
  "skill/levels/spec-task.md": [],
  "skill/phases/accept.md": [],
  "skill/phases/build.md": [],
  "skill/phases/delivery.md": [],
  "skill/phases/review.md": [],
  "skill/reference/actions.md": [],
  "skill/reference/follow-up.md": [],
  "skill/reference/formats.md": [],
  "skill/reference/images.md": [],
  "skill/reference/model-tiers.md": [],
  "skill/reference/new-project.md": [],
  "skill/reference/paseo.md": [],
  "skill/reference/several-questions.md": [],
  "skill/reference/shell.md": [],
  "skill/reference/shell-permissions.md": [],
  "skill/reference/review-later-round.md": [],
  "skill/reference/tickets.md": [],
  "skill/roles/implementer.md": [],
  "skill/roles/manager.md": [],
  "skill/roles/owner.md": [],
  "skill/roles/researcher.md": [],
  "skill/roles/reviewer.md": [],
  "skill/templates/brief.md": [],
  "skill/templates/definition-of-done.md": [],
  "skill/templates/final.md": [],
  "skill/templates/handoff.md": [],
  "skill/templates/plan.md": [],
  "skill/templates/pull-request.md": [],
  "skill/templates/re-review-comment.md": [],
  "skill/templates/review-comment.md": [],
  "skill/templates/shape-ticket.md": [],
  "skill/templates/spec.md": [],
  "skill/templates/verdict-comment.md": [],
  "templates/manager-AGENTS.md": ["acceptAlsoMerges", "baseBranch", "delivery", "maxParallelOwners", "ownerModel", "ownerMode", "ownerThinking", "paseoProjectId", "project", "repoPath", "skill", "stage", "standingOrders", "subagentModels", "suggestions", "ticketPrefix", "tracker"],
  "templates/messages/accept-fresh-owner.md": ["found", "mergeInstruction", "ticket"],
  "templates/messages/accept-question-refused.md": ["refused"],
  "templates/messages/accept-unfinished.md": ["pullRequest", "skill", "ticket"],
  "templates/messages/accept.md": ["found", "mergeInstruction", "ticket"],
  "templates/messages/accepting-too-early.md": ["missing", "skill", "status", "ticket"],
  "templates/messages/after-done.md": ["afterDone", "merge"],
  "templates/messages/answer.md": ["text"],
  "templates/messages/approval-repeated.md": ["questions", "skill", "ticket"],
  "templates/messages/carried-questions.md": ["questions"],
  "templates/messages/catch-up.md": ["project"],
  "templates/messages/compact-instructions.md": [],
  "templates/messages/crash-recovery.md": ["error", "skill"],
  "templates/messages/decision-correction.md": ["problems"],
  "templates/messages/decision-held.md": ["held", "open"],
  "templates/messages/delivery-missing.md": ["missing", "skill", "ticket"],
  "templates/messages/delivery-with-open-question.md": ["question", "ticket"],
  "templates/messages/dependency-cleared.md": ["afterDone", "dependents", "recount", "status", "ticket"],
  "templates/messages/evidence-missing.md": ["folder", "missing", "skill", "ticket"],
  "templates/messages/handoff-request.md": ["skill", "ticket", "usedTokens"],
  "templates/messages/headroom-recovered.md": ["current", "max"],
  "templates/messages/interrupted.md": [],
  "templates/messages/manager-compact-instructions.md": ["handoff"],
  "templates/messages/manager-compact-request.md": ["handoff", "usedTokens"],
  "templates/messages/manager-handoff-request.md": ["handoff", "usedTokens"],
  "templates/messages/manager-opening.md": ["project"],
  "templates/messages/manager-queue-restart.md": ["handoff", "minutes", "recount", "tickets"],
  "templates/messages/manager-reload.md": ["handoff", "skill"],
  "templates/messages/manager-restart.md": [],
  "templates/messages/manager-resumed.md": ["skill", "why"],
  "templates/messages/new-prototype.md": ["project", "skill"],
  "templates/messages/new-project.md": ["project", "skill"],
  "templates/messages/no-approval.md": ["base", "branch", "commits", "skill", "ticket"],
  "templates/messages/no-plan.md": ["base", "branch", "commits", "skill", "ticket"],
  "templates/messages/nudge.md": [],
  "templates/messages/owner-slot-freed.md": ["recount", "status", "ticket"],
  "templates/messages/pause.md": ["skill", "ticket", "timeoutMinutes"],
  "templates/messages/permission-denied.md": ["path", "rule", "skill", "why"],
  "templates/messages/plan-changes.md": ["text"],
  "templates/messages/plan-lint.md": ["gaps", "skill", "ticket"],
  "templates/messages/plan-without-mockups.md": ["missing", "skill", "ticket"],
  "templates/messages/planning-question.md": ["question"],
  "templates/messages/question-dismissed.md": ["id", "question"],
  "templates/messages/queue-idle.md": ["recount", "tickets"],
  "templates/messages/recount.md": ["cap", "countingTickets", "counting", "freeSlots", "held", "owned", "recount", "startable", "threads", "waiting"],
  "templates/messages/relaunch-owner.md": ["agentId", "carriedQuestions", "previousAgentId", "project", "skill", "ticket", "tracker", "workspaceId"],
  "templates/messages/reload.md": ["skill", "ticket"],
  "templates/messages/request-changes.md": ["text", "ticket"],
  "templates/messages/spec-change.md": ["text", "ticket", "title"],
  "templates/messages/step-accept.md": ["page", "skill", "text", "ticket"],
  "templates/messages/step-build.md": ["children", "page", "skill", "text", "ticket"],
  "templates/messages/step-delivery.md": ["missing", "page", "skill", "text", "ticket"],
  "templates/messages/step-level.md": ["level", "page", "skill", "text", "ticket"],
  "templates/messages/step-prototype.md": ["page", "skill", "text", "ticket"],
  "templates/messages/step-review.md": ["level", "page", "range", "skill", "text", "ticket"],
  "templates/messages/step-shape.md": ["page", "skill", "text", "ticket"],
  "templates/messages/step-spec-task.md": ["page", "skill", "text", "ticket"],
  "templates/messages/subagent-crashed.md": ["agentId", "reason", "role", "ticket", "title"],
  "templates/messages/subagent-question-gated.md": ["questions", "skill", "ticket"],
  "templates/messages/subagent-report.md": ["agentId", "report", "role", "ticket", "title"],
  "templates/messages/ticket-done.md": ["afterDone", "ticket"],
  "templates/messages/ticket-queued.md": ["recount", "tickets"],
  "templates/messages/ticket-reopened.md": ["branch", "note", "pastOwners", "round", "ticket", "title"],
  "templates/messages/unlabelled-agent.md": ["agent", "id", "skill", "ticket"],
  "templates/messages/unparked-held.md": ["reason", "ticket"],
  "templates/permission-rules.md": ["why"],
  "templates/standing-orders.md": [],
  "templates/suggestions.md": [],
};

/**
 * A heading is kept only as a whole line: `## Records` must not pass through `## Records the plugin
 * writes`. Any other string may sit inside a line.
 */
function keeps(text: string, kept: string): boolean {
  if (!kept.startsWith("#")) return text.includes(kept);
  return text.split("\n").some((line) => line.trimEnd() === kept);
}

function placeholders(text: string): string[] {
  return [...new Set((text.match(/\{\{[^}]+\}\}/g) ?? []).map((found) => found.slice(2, -2)))].sort();
}

describe("strings the plugin reads", () => {
  for (const [file, strings] of Object.entries(KEPT)) {
    it(`${file} keeps them`, () => {
      const text = read(file);
      expect(strings.filter((kept) => !keeps(text, kept))).toEqual([]);
    });
  }
});

describe("pages and their placeholders", () => {
  for (const [file, expected] of Object.entries(PLACEHOLDERS)) {
    it(`${file} still exists with the same placeholders`, () => {
      expect(existsSync(join(ROOT, file))).toBe(true);
      expect(placeholders(read(file))).toEqual([...expected].sort());
    });
  }
});
