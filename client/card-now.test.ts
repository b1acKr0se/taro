import { describe, expect, it } from "vitest";

import type { Card } from "../shared/contracts";
import type { StoredDecision } from "../shared/state";
import { cardFooterLine, cardFooterParts, cardNowLine, pauseRow, phaseOf, questionContext } from "./card-now";

const NOW = Date.parse("2026-01-01T12:00:00Z");

const owner = {
  id: "agent-1",
  title: "NA-027",
  status: "idle",
  provider: "claude",
  model: null,
  thinking: null,
  workspaceId: null,
  pendingPermissions: 0,
  updatedAt: "2026-01-01T00:00:00Z",
  contextUsedTokens: null,
  contextMaxTokens: null,
  createdAt: null,
  turnStartedAt: null,
};

const status = { state: "waiting" as const, text: "implementer building NA-027.01", at: "2026-01-01T11:55:00Z" };

function implementer(parts: Partial<Card["subagents"][number]>): Card["subagents"][number] {
  return { ...owner, id: "agent-2", title: "NA-027.01 · implementer: building NA-027.01", status: "running", role: "implementer", createdAt: "2026-01-01T11:48:00Z", ...parts };
}

function decision(parts: Partial<StoredDecision>): StoredDecision {
  return {
    id: "naming",
    question: "Call it drafts?",
    why: "",
    blocking: false,
    options: [],
    recommended: "",
    reason: "",
    default: "",
    withdrawn: false,
    problems: [],
    key: "agent-1:naming",
    project: "notes-app",
    ticket: "NA-027",
    agentId: "agent-1",
    agentRole: "owner",
    agentTitle: null,
    askedAt: "2026-01-01T00:00:00Z",
    turn: null,
    status: "open",
    answer: null,
    ...parts,
  };
}

function card(parts: Partial<Card>): Card {
  return {
    id: "NA-027",
    title: "Sync conflicts",
    status: "In Progress",
    column: "working",
    labels: [],
    complexity: null,
    investigation: false,
    parent: null,
    children: [],
    acceptanceDone: 0,
    acceptanceTotal: 0,
    updatedAt: null,
    owner,
    ownerElsewhere: null,
    pullRequest: null,
    pullRequestMerged: false,
    pullRequestState: null,
    pullRequestBodyWarning: null,
    deliveryMissing: null,
    lastStatus: null,
    stalled: false,
    stalledReason: null,
    decisions: [],
    subagents: [],
    pastAgents: [],
    latestMilestone: null,
    activity: null,
    backgroundWait: null,
    evidence: null,
    accepted: null,
    notMerged: null,
    permission: null,
    delivered: null,
    pause: null,
    pausable: false,
    queuedWait: null,
    childrenWorking: 0,
    ...parts,
  };
}

describe("cardNowLine", () => {
  // TR-306: what an owner waits on in the background.
  describe("a background wait", () => {
    const wait = { kind: "command" as const, what: "npm test > /tmp/t.log", since: "2026-01-01T11:48:00Z", more: 1 };

    it("is the idle owner's line, with what it runs, how long and how many more", () => {
      expect(cardNowLine(card({ owner, lastStatus: status, backgroundWait: wait }), NOW)).toEqual({
        kind: "background",
        headline: "Waiting on a background command",
        detail: "npm test > /tmp/t.log · running 12m · 1 more running",
      });
    });

    it("names a monitor", () => {
      const line = cardNowLine(card({ owner, backgroundWait: { kind: "monitor", what: "daemon log", since: "2026-01-01T11:57:00Z", more: 0 } }), NOW);
      expect(line).toMatchObject({ kind: "background", headline: "Waiting on a monitor", detail: "daemon log · running 3m" });
    });

    it("only joins the detail of an owner mid-turn", () => {
      const running = { ...owner, status: "running", turnStartedAt: "2026-01-01T11:59:00Z" };
      const line = cardNowLine(card({ owner: running, lastStatus: status, backgroundWait: wait, activity: { text: "running tests", at: "2026-01-01T11:59:30Z" } }), NOW);
      expect(line).toMatchObject({ kind: "working", headline: "Running tests" });
      expect(line?.detail).toContain("waiting on a background command running 12m");
    });

    it("gives way to a subagent the owner waits on", () => {
      expect(cardNowLine(card({ owner, lastStatus: status, backgroundWait: wait, subagents: [implementer({})] }), NOW)).toMatchObject({ kind: "subagent" });
    });

    it("leaves a card without one as it was", () => {
      expect(cardNowLine(card({ owner, lastStatus: status }), NOW)).toMatchObject({ kind: "status" });
    });
  });

  it("says nothing for a queued card with no status", () => {
    expect(cardNowLine(card({ column: "queued", owner: null }), NOW)).toBeNull();
  });

  it("says nothing for a queued child, whose status line is its parent owner's", () => {
    expect(cardNowLine(card({ column: "queued", parent: "NA-027", lastStatus: status }), NOW)).toBeNull();
  });

  // TR-178: a started child with no agent of its own is placed by its parent's owner, whose work the parent card shows.
  describe("a started child between its subagents", () => {
    const child = { id: "NA-027.01", parent: "NA-027" };
    const running = { ...owner, status: "running", turnStartedAt: "2026-01-01T11:59:00Z" };

    it("names its parent's owner rather than repeating the owner's running work", () => {
      expect(cardNowLine(card({ ...child, owner: running, lastStatus: status, activity: { text: "running tests", at: "2026-01-01T11:59:30Z" } }), NOW)).toEqual({
        kind: "parent-owner",
        headline: "With NA-027's owner",
        detail: "no subagent running",
      });
    });

    it("does not repeat the idle owner's status line either", () => {
      expect(cardNowLine(card({ ...child, lastStatus: status }), NOW)).toEqual({ kind: "parent-owner", headline: "With NA-027's owner", detail: "no subagent running" });
    });

    it("shows its own newest milestone under the owner", () => {
      const latestMilestone = { kind: "MILESTONE", time: "2026-01-01T11:57:00Z", text: "implementer's report verified" };
      expect(cardNowLine(card({ ...child, owner: running, lastStatus: status, latestMilestone }), NOW)).toEqual({
        kind: "parent-owner",
        headline: "With NA-027's owner",
        detail: "Implementer's report verified · 3m ago",
      });
    });

    it("shows its own running subagent as before", () => {
      expect(cardNowLine(card({ ...child, owner: running, lastStatus: status, subagents: [implementer({})] }), NOW)).toEqual({
        kind: "subagent",
        headline: "Implementer building NA-027.01",
        detail: "running 12m",
      });
    });

    it("says nothing of the owner once it is finished", () => {
      expect(cardNowLine(card({ ...child, status: "Done", column: "done", lastStatus: status }), NOW)).toBeNull();
    });
  });

  it("shows the owner's last status line as the headline, its state and age as the detail", () => {
    expect(cardNowLine(card({ lastStatus: status }), NOW)).toEqual({ kind: "status", state: "waiting", headline: "Implementer building NA-027.01", detail: "Waiting · 5m ago" });
  });

  it("prefers the running subagent over the owner's status line that repeats it", () => {
    expect(cardNowLine(card({ lastStatus: status, subagents: [implementer({})] }), NOW)).toEqual({ kind: "subagent", headline: "Implementer building NA-027.01", detail: "running 12m" });
  });

  it("counts the other running subagents in the detail", () => {
    const line = cardNowLine(card({ subagents: [implementer({}), implementer({ id: "agent-3", createdAt: "2026-01-01T11:40:00Z" })] }), NOW);
    expect(line?.detail).toBe("running 12m · 1 more running");
  });

  it("ignores an idle subagent", () => {
    expect(cardNowLine(card({ lastStatus: status, subagents: [implementer({ status: "idle" })] }), NOW)?.kind).toBe("status");
  });

  // TR-080: mid-turn the end-of-turn status is the previous turn's ("waiting: scope approval" 9 minutes after the approval).
  describe("while the owner works", () => {
    const running = { ...owner, status: "running", turnStartedAt: "2026-01-01T11:51:00Z" };
    const approval = { state: "waiting" as const, text: "scope approval for NA-027", at: "2026-01-01T11:50:00Z" };

    it("never shows the previous turn's waiting status, only that it works and since when", () => {
      expect(cardNowLine(card({ owner: running, lastStatus: approval }), NOW)).toEqual({ kind: "working", headline: "Working", detail: "started 9m ago" });
    });

    it("says what it is doing now, from its latest tool call", () => {
      const activity = { text: "running tests", at: "2026-01-01T11:59:30Z" };
      expect(cardNowLine(card({ owner: running, lastStatus: approval, activity }), NOW)).toEqual({ kind: "working", headline: "Running tests", detail: "Working · just now" });
    });

    it("leads with this turn's milestone, the current tool beside it", () => {
      const latestMilestone = { kind: "MILESTONE", time: "2026-01-01T11:54Z", text: "fix built, tests green; next: screenshots" };
      const activity = { text: "taking screenshots", at: "2026-01-01T11:59:30Z" };
      expect(cardNowLine(card({ owner: running, lastStatus: approval, latestMilestone, activity }), NOW)).toEqual({
        kind: "working",
        headline: "Fix built, tests green; next: screenshots",
        detail: "Working · 6m ago · now taking screenshots",
      });
    });

    it("counts a milestone stamped in the minute the turn started as this turn's", () => {
      const latestMilestone = { kind: "MILESTONE", time: "2026-01-01T11:51Z", text: "approved; building" };
      expect(cardNowLine(card({ owner: { ...running, turnStartedAt: "2026-01-01T11:51:40Z" }, latestMilestone }), NOW)?.headline).toBe("Approved; building");
    });

    it("ignores a milestone and a tool call from before the turn", () => {
      const latestMilestone = { kind: "MILESTONE", time: "2026-01-01T11:40Z", text: "plan written" };
      const activity = { text: "updating the ticket", at: "2026-01-01T11:49:00Z" };
      expect(cardNowLine(card({ owner: running, lastStatus: approval, latestMilestone, activity }), NOW)).toEqual({ kind: "working", headline: "Working", detail: "started 9m ago" });
    });

    it("without the turn's start, takes what is newer than the last status line", () => {
      const unknownStart = { ...running, turnStartedAt: null };
      const latestMilestone = { kind: "MILESTONE", time: "2026-01-01T11:40Z", text: "plan written" };
      expect(cardNowLine(card({ owner: unknownStart, lastStatus: approval, latestMilestone }), NOW)).toEqual({ kind: "working", headline: "Working", detail: null });
      const activity = { text: "editing card-now.ts", at: "2026-01-01T11:58:00Z" };
      expect(cardNowLine(card({ owner: unknownStart, lastStatus: approval, activity }), NOW)).toMatchObject({ headline: "Editing card-now.ts", detail: "Working · 2m ago" });
    });

    it("falls back to plain Working when a time cannot be read", () => {
      const latestMilestone = { kind: "MILESTONE", time: "2026-01-01T11:55Z", text: "tests green" };
      const activity = { text: "running tests", at: "2026-01-01T11:59:00Z" };
      expect(cardNowLine(card({ owner: { ...running, turnStartedAt: "garbage" }, latestMilestone, activity }), NOW)).toEqual({ kind: "working", headline: "Working", detail: null });
      expect(cardNowLine(card({ owner: running, latestMilestone: { ...latestMilestone, time: "garbage" }, activity: { ...activity, at: "" } }), NOW)).toEqual({
        kind: "working",
        headline: "Working",
        detail: "started 9m ago",
      });
    });

    // TR-153: the delivering turn (or a reply while it awaits acceptance) says so, never the acceptance it has not finished.
    it("reads Delivering… on a delivered ticket until the turn ends, with this turn's tool call", () => {
      const delivered = { status: "Awaiting acceptance", column: "working" as const, delivered: "Drafts work offline.", evidence: null };
      expect(cardNowLine(card({ ...delivered, owner: running, lastStatus: approval }), NOW)).toEqual({ kind: "working", headline: "Delivering…", detail: "started 9m ago" });
      const activity = { text: "updating the ticket", at: "2026-01-01T11:59:30Z" };
      expect(cardNowLine(card({ ...delivered, owner: running, activity }), NOW)).toEqual({ kind: "working", headline: "Delivering…", detail: "Updating the ticket · just now" });
      // A tool call from before the turn is the previous turn's, and a milestone does not replace the headline.
      const latestMilestone = { kind: "MILESTONE", time: "2026-01-01T11:55Z", text: "evidence recorded" };
      expect(cardNowLine(card({ ...delivered, owner: running, latestMilestone, activity: { ...activity, at: "2026-01-01T11:40:00Z" } }), NOW)).toEqual({
        kind: "working",
        headline: "Delivering…",
        detail: "started 9m ago",
      });
      expect(cardNowLine(card({ ...delivered, owner: { ...running, turnStartedAt: null } }), NOW)).toEqual({ kind: "working", headline: "Delivering…", detail: null });
      // Once the turn ends: the acceptance.
      expect(cardNowLine(card({ ...delivered, column: "needs-you", owner: { ...running, status: "idle" } }), NOW)).toMatchObject({ kind: "call", headline: "Drafts work offline." });
    });

    it("says it was accepted, not Delivering…, while the owner merges", () => {
      const accepted = { at: "2026-01-01T11:58:00Z", merging: "into main" };
      expect(cardNowLine(card({ status: "Awaiting acceptance", owner: running, accepted }), NOW)?.kind).toBe("accepted");
    });

    it("still says what it waits for when a permission is pending", () => {
      const permission = { title: "Allow Bash?", detail: "npm install", id: "p1", agentId: null, role: null, workspaceId: null, count: 1 };
      const asking = { ...running, pendingPermissions: 1 };
      expect(cardNowLine(card({ owner: asking, lastStatus: approval, permission, activity: { text: "running tests", at: "2026-01-01T11:59:00Z" } }), NOW)).toMatchObject({
        kind: "call",
        headline: "Allow Bash?",
        action: "Review",
      });
    });

    it("still asks an open question first, with when it was asked", () => {
      expect(cardNowLine(card({ owner: running, decisions: [decision({ askedAt: "2026-01-01T11:57:00Z" })] }), NOW)).toMatchObject({ kind: "call", detail: "asked 3m ago" });
    });
  });

  describe("while the owner is idle", () => {
    it("shows a status line given after its milestone", () => {
      const latestMilestone = { kind: "MILESTONE", time: "2026-01-01T11:55Z", text: "tests green" };
      expect(cardNowLine(card({ lastStatus: status, latestMilestone }), NOW)).toMatchObject({ kind: "status", headline: "Implementer building NA-027.01", detail: "Waiting · 5m ago" });
    });

    it("shows a milestone newer than the status line instead, marked idle", () => {
      const latestMilestone = { kind: "MILESTONE", time: "2026-01-01T11:57Z", text: "review fixes pushed" };
      expect(cardNowLine(card({ lastStatus: status, latestMilestone }), NOW)).toEqual({ kind: "milestone", headline: "Review fixes pushed", detail: "Idle · 3m ago" });
      expect(cardNowLine(card({ latestMilestone }), NOW)?.kind).toBe("milestone");
    });

    it("ignores a milestone without a time", () => {
      expect(cardNowLine(card({ lastStatus: status, latestMilestone: { kind: "MILESTONE", time: null, text: "x" } }), NOW)?.kind).toBe("status");
    });
  });

  it("prefers what the card asks of you over a running subagent, naming every other ask in the detail", () => {
    const line = cardNowLine(
      card({
        status: "Awaiting acceptance",
        subagents: [implementer({})],
        owner: { ...owner, pendingPermissions: 2 },
        permission: { title: "Edit", detail: null, id: null, agentId: null, role: null, workspaceId: null, count: 2 },
        // An investigation delivers with its question open; an implementer's question holds no Accept back (TR-146).
        decisions: [decision({ agentRole: "implementer" }), decision({ id: "investigation-done", key: "agent-1:investigation-done", question: "Accept the findings?", blocking: true })],
      }),
      NOW,
    );
    expect(line).toMatchObject({
      kind: "call",
      action: "Answer",
      headline: "Accept the findings?",
      detail: "Blocking · asked 12h ago · 1 more question · also ready to accept · also waiting on 2 permissions",
    });
  });

  it("gives the question in the asker's words, with how long ago it was asked (TR-045)", () => {
    expect(cardNowLine(card({ decisions: [decision({ askedAt: "2026-01-01T11:55:00Z" })] }), NOW)).toMatchObject({ headline: "Call it drafts?", detail: "asked 5m ago", action: "Answer" });
  });

  it("leaves the age out when the time is unknown", () => {
    expect(cardNowLine(card({ decisions: [decision({ askedAt: "" })] }), NOW)).toMatchObject({ headline: "Call it drafts?", detail: null });
  });

  it("says what a permission asks, the rest counted", () => {
    const permission = { title: "Run a command", detail: "npm install", id: null, agentId: "agent-1", role: "owner" as const, workspaceId: null, count: 1 };
    expect(cardNowLine(card({ owner: { ...owner, pendingPermissions: 1 }, permission }), NOW)).toMatchObject({ headline: "Run a command", detail: "npm install", action: "Review" });
    expect(cardNowLine(card({ owner: { ...owner, pendingPermissions: 3 }, permission: { ...permission, count: 3 } }), NOW)).toMatchObject({ detail: "npm install · 2 more permissions" });
    expect(cardNowLine(card({ owner: { ...owner, pendingPermissions: 2 }, permission: { ...permission, title: "Edit", detail: null, count: 2 } }), NOW)).toMatchObject({ detail: "1 more permission" });
  });

  // TR-096: who asks leads the line when it is not the owner, whatever the owner is doing.
  it("names the subagent that asks, ahead of what it asks", () => {
    const permission = { title: "Allow Bash?", detail: "npm test", id: "p1", agentId: "researcher-1", role: "researcher" as const, workspaceId: null, count: 2 };
    expect(cardNowLine(card({ owner: { ...owner, status: "running" }, permission }), NOW)).toMatchObject({ kind: "call", headline: "Researcher asks: Allow Bash?", detail: "npm test · 1 more permission", action: "Review" });
  });

  it("leads a delivery with its summary, readiness and evidence under it", () => {
    const evidence = { checks: [{ command: "npm test", result: "ok" }], review: "self", ux: null, screenshots: [], screenshotsNone: "no visible change", missing: [], complete: true };
    expect(cardNowLine(card({ status: "Awaiting acceptance", column: "needs-you", evidence, delivered: "Notes sync offline." }), NOW)).toMatchObject({
      headline: "Notes sync offline.",
      detail: "Ready to accept · 1 check · review · no screenshots: no visible change",
      action: "Request changes",
    });
  });

  it("puts the whole evidence under Ready to accept", () => {
    const evidence = { checks: [{ command: "npm test", result: "ok" }], review: "self", ux: null, screenshots: [{ file: "a.png", caption: "", present: true, path: "/tmp/a.png" }], screenshotsNone: null, missing: [], complete: true };
    expect(cardNowLine(card({ status: "Awaiting acceptance", column: "needs-you", evidence }), NOW)).toMatchObject({
      kind: "call",
      action: "Request changes",
      headline: "Ready to accept",
      detail: "1 check · review · 1 screenshot",
    });
  });

  it("says a delivery with incomplete evidence is not ready, naming what is missing", () => {
    const evidence = { checks: [], review: null, ux: null, screenshots: [], screenshotsNone: null, missing: ["checks", "review"], complete: false };
    expect(cardNowLine(card({ status: "Awaiting acceptance", column: "needs-you", evidence }), NOW)).toMatchObject({ headline: "Not ready to accept", detail: "Evidence missing: checks, review", action: "Review" });
  });

  it("shows acceptance without an evidence record with no detail", () => {
    expect(cardNowLine(card({ status: "Awaiting acceptance", column: "needs-you" }), NOW)).toMatchObject({ headline: "Ready to accept", detail: null });
  });

  it("says an accepted delivery is merging, with nothing to press (TR-031)", () => {
    const accepted = card({ status: "Awaiting acceptance", accepted: { at: "2026-01-01T11:58:00Z", merging: "into main" }, lastStatus: status });
    expect(cardNowLine(accepted, NOW)).toEqual({ kind: "accepted", headline: "Accepted · merging into main", detail: "2m ago" });
    expect(cardNowLine({ ...accepted, accepted: { at: "2026-01-01T11:58:00Z", merging: null } }, NOW)?.headline).toBe("Accepted · closing the ticket");
  });

  it("leads with why an accepted delivery did not merge, keeping the delivery and Accept (TR-109)", () => {
    const notMerged = { at: "2026-01-01T11:58Z", reason: "the main checkout is on release-2, not main", merged: false };
    expect(cardNowLine(card({ status: "Awaiting acceptance", column: "needs-you", delivered: "Drafts work offline.", notMerged }), NOW)).toMatchObject({
      kind: "call",
      action: "Request changes",
      headline: "Not merged: the main checkout is on release-2, not main",
      detail: "Drafts work offline. · Ready to accept",
    });
  });

  it("says a pull request merged when only the local base branch is behind (TR-110)", () => {
    const notMerged = { at: "2026-01-01T11:58Z", reason: "the main checkout has uncommitted changes in src/app.ts; commit or discard them, then Accept again", merged: true };
    expect(cardNowLine(card({ status: "Awaiting acceptance", column: "needs-you", delivered: "Drafts work offline.", notMerged }), NOW)).toMatchObject({
      kind: "call",
      headline: "Merged; the local base branch was not updated: the main checkout has uncommitted changes in src/app.ts; commit or discard them, then Accept again",
    });
  });

  it("still puts a question raised while merging first", () => {
    const accepted = card({ status: "Awaiting acceptance", accepted: { at: "2026-01-01T11:58:00Z", merging: "into main" }, decisions: [decision({})] });
    expect(cardNowLine(accepted, NOW)?.kind).toBe("call");
  });

  it("says where a teammate's owner runs", () => {
    expect(cardNowLine(card({ owner: null, ownerElsewhere: "laptop-b" }), NOW)).toEqual({ kind: "elsewhere", headline: "Owner runs on laptop-b", detail: null });
  });

  it("puts the stalled reason first, even over open decisions", () => {
    const line = cardNowLine(card({ column: "stalled", stalledReason: "Crashed twice within an hour", lastStatus: status, decisions: [decision({})] }), NOW);
    expect(line).toEqual({ kind: "stalled", headline: "Crashed twice within an hour", detail: "5m ago" });
  });

  it("explains a stall without a recorded reason from the owner's state and last words", () => {
    const stalled = (parts: Partial<Card>) => cardNowLine(card({ column: "stalled", ...parts }), NOW);
    expect(stalled({ owner: null })).toEqual({ kind: "stalled", headline: "No owner is running", detail: null });
    expect(stalled({ owner: { ...owner, status: "error" } })).toMatchObject({ headline: "The owner stopped with an error" });
    expect(stalled({ owner: { ...owner, status: "closed" } })).toMatchObject({ headline: "The owner was closed" });
    expect(stalled({ lastStatus: { state: "failed", text: "tests need a database", at: status.at } })).toMatchObject({ headline: "Failed: tests need a database", detail: "5m ago" });
    expect(stalled({ lastStatus: status })).toMatchObject({ headline: "Still idle after a nudge", detail: "Last said: implementer building NA-027.01 · 5m ago" });
    expect(stalled({})).toEqual({ kind: "stalled", headline: "Still idle after a nudge", detail: null });
  });
});

describe("park lines (TR-088, TR-166)", () => {
  it("badges a ticket parked before it started as not started, never Queued", () => {
    const parked = { state: "paused" as const, since: null, withoutHandoff: false, notStarted: true };
    expect(phaseOf({ status: "Queued", pause: parked })).toBe("Not started");
    expect(phaseOf({ status: "In Progress", pause: { ...parked, notStarted: false } })).toBe("In Progress");
    expect(phaseOf({ status: "Queued", pause: null })).toBe("Queued");
    // A just-dispatched owner parked through its handoff: started, so its status, Queued, stays.
    expect(phaseOf({ status: "Queued", pause: { ...parked, notStarted: false } })).toBe("Queued");
    // Resumed with no free slot, it starts next: Queued again.
    expect(phaseOf({ status: "Queued", pause: { ...parked, state: "queued-to-resume" } })).toBe("Queued");
  });

  it("says parking over the owner's own line and questions", () => {
    const line = cardNowLine(card({ pause: { state: "pausing", since: "2026-01-01T11:58:00Z", withoutHandoff: false, notStarted: false }, lastStatus: status, decisions: [decision({})] }), NOW);
    expect(line).toEqual({ kind: "pause", state: "pausing", headline: "Parking: the owner is writing its handoff", detail: "asked 2m ago · parks without one after 10 min" });
  });

  it("says parked, with or without a handoff or before it started, and queued to resume", () => {
    const paused = (withoutHandoff: boolean) => cardNowLine(card({ column: "parked", owner: null, pause: { state: "paused", since: "2026-01-01T11:00:00Z", withoutHandoff, notStarted: false } }), NOW);
    expect(cardNowLine(card({ column: "parked", pause: { state: "paused", since: "2026-01-01T11:00Z", withoutHandoff: false, notStarted: false, awaiting: true } }), NOW)).toMatchObject({ detail: "1h ago · Resume brings the Accept card back" });
    expect(paused(false)).toEqual({ kind: "pause", state: "paused", headline: "Parked by you", detail: "1h ago · resumes from its handoff" });
    expect(paused(true)?.detail).toBe("1h ago · no handoff: resumes from the latest milestone");
    const unstarted = cardNowLine(card({ column: "parked", owner: null, pause: { state: "paused", since: "2026-01-01T11:00:00Z", withoutHandoff: false, notStarted: true } }), NOW);
    expect(unstarted).toEqual({ kind: "pause", state: "paused", headline: "Parked by you", detail: "1h ago · not started: Resume puts it back in Queued" });
    const queued = cardNowLine(card({ column: "queued", owner: null, pause: { state: "queued-to-resume", since: null, withoutHandoff: false, notStarted: false } }), NOW);
    expect(queued).toEqual({ kind: "pause", state: "queued-to-resume", headline: "Queued to resume", detail: "a fresh owner starts when a slot frees" });
    const queuedSince = cardNowLine(card({ column: "queued", owner: null, pause: { state: "queued-to-resume", since: "2026-01-01T11:58Z", withoutHandoff: false, notStarted: false } }), NOW);
    expect(queuedSince?.detail).toBe("a fresh owner starts when a slot frees · Resume pressed 2m ago");
  });

  it("words the ticket view's row without repeating its label", () => {
    expect(pauseRow({ state: "pausing", since: "2026-01-01T11:58:00Z", withoutHandoff: false, notStarted: false }, NOW)).toEqual({
      label: "Parking:",
      value: "the owner is writing its handoff · asked 2m ago · parks without one after 10 min",
    });
    expect(pauseRow({ state: "paused", since: "2026-01-01T11:00Z", withoutHandoff: false, notStarted: false }, NOW)).toEqual({ label: "Parked:", value: "by you · 1h ago · resumes from its handoff" });
    expect(pauseRow({ state: "paused", since: null, withoutHandoff: true, notStarted: false }, NOW)).toEqual({ label: "Parked:", value: "by you · no handoff: resumes from the latest milestone" });
    expect(pauseRow({ state: "paused", since: null, withoutHandoff: false, notStarted: true }, NOW)).toEqual({ label: "Parked:", value: "by you · not started: Resume puts it back in Queued" });
    expect(pauseRow({ state: "queued-to-resume", since: "2026-01-01T11:58Z", withoutHandoff: false, notStarted: false }, NOW)).toEqual({
      label: "Resuming:",
      value: "queued: a fresh owner starts when a slot frees · Resume pressed 2m ago",
    });
    expect(pauseRow({ state: "queued-to-resume", since: null, withoutHandoff: false, notStarted: false }, NOW).value).toBe("queued: a fresh owner starts when a slot frees");
  });
});

describe("cardFooterParts", () => {
  it("is empty for a bare card", () => {
    expect(cardFooterParts(card({ owner: null }))).toEqual([]);
  });

  it("lists complexity, investigation, context and subagents in order", () => {
    const parts = cardFooterParts(
      card({ complexity: "high", investigation: true, ownerElsewhere: "laptop", owner: { ...owner, contextUsedTokens: 153_400 }, subagents: [implementer({}), implementer({ id: "agent-3" })] }),
    );
    expect(parts).toEqual(["high", "investigation", "context 153k", "2 subagents"]);
    expect(cardFooterParts(card({ subagents: [implementer({})] }))).toEqual(["1 subagent"]);
  });

  it("leaves a child's context to its parent's card", () => {
    expect(cardFooterParts(card({ parent: "NA-027", owner: { ...owner, contextUsedTokens: 153_400 }, subagents: [implementer({})] }))).toEqual(["1 subagent"]);
  });
});

describe("cardFooterLine", () => {
  const long = { complexity: "medium", investigation: true, owner: { ...owner, contextUsedTokens: 166_000 }, subagents: [implementer({}), implementer({ id: "agent-3" })] };

  it("joins the parts and ends with the dot before the PR, a no-break space before every dot", () => {
    const line = cardFooterLine(card({ ...long, pullRequest: "https://github.com/example/notes-app/pull/12" }));
    expect(line.meta).toBe("medium\u00a0· investigation\u00a0· context 166k\u00a0· 2 subagents\u00a0·");
    // Plain "PR #12" as on a Done card, without the repository (TR-127).
    expect(line.pullRequest).toBe("PR\u00a0#12");
    // A plain space before a dot would let a wrapped line start with it (TR-095).
    expect(`${line.meta}${line.pullRequest}`).not.toMatch(/ ·/);
  });

  it("has no trailing separator without a PR, and no leading one with only a PR", () => {
    expect(cardFooterLine(card(long))).toEqual({ meta: "medium\u00a0· investigation\u00a0· context 166k\u00a0· 2 subagents", pullRequest: null });
    expect(cardFooterLine(card({ pullRequest: "https://github.com/example/notes-app/pull/14" }))).toEqual({ meta: "", pullRequest: "PR\u00a0#14" });
    expect(cardFooterLine(card({}))).toEqual({ meta: "", pullRequest: null });
  });
});

describe("questionContext", () => {
  it("says whether it blocks and how long ago it was asked", () => {
    expect(questionContext({ blocking: true, askedAt: "2026-01-01T11:58:00Z" }, NOW)).toBe("Blocking · asked 2m ago");
    expect(questionContext({ blocking: false, askedAt: "2026-01-01T11:59:50Z" }, NOW)).toBe("asked just now");
  });
  it("is empty for a non-blocking question asked at an unknown time", () => {
    expect(questionContext({ blocking: false, askedAt: "" }, NOW)).toBeNull();
    expect(questionContext({ blocking: true, askedAt: "" }, NOW)).toBe("Blocking");
  });
});

describe("queued wait lines (TR-138)", () => {
  type Wait = Omit<NonNullable<Card["queuedWait"]>, "slot" | "needsHost" | "claimedBy"> & Partial<Pick<NonNullable<Card["queuedWait"]>, "slot" | "needsHost" | "claimedBy">>;
  const queued = (wait: Wait | null, parts: Partial<Card> = {}) =>
    cardNowLine(card({ column: "queued", status: "Queued", owner: null, queuedWait: wait === null ? null : { slot: null, needsHost: null, claimedBy: null, ...wait }, ...parts }), NOW);

  it("says a ticket labelled for another host needs it", () => {
    expect(queued({ on: [], dependencies: [], hold: null, needsHost: "macbook" })?.headline).toBe("Needs host-macbook");
    expect(queued({ on: [], dependencies: [], hold: null, claimedBy: "macbook" })?.headline).toBe("Claimed by macbook");
  });

  it("names the dependency and its status, and says it is one", () => {
    expect(queued({ on: [{ id: "NA-031", status: "Planning" }], dependencies: ["NA-031"], hold: null })).toEqual({
      kind: "queued",
      headline: "Waits on NA-031",
      detail: null,
    });
  });

  it("names the ticket a hold names, with the hold's reason under it", () => {
    const reason = "overlaps NA-031, which now owns the acceptance card; start once NA-031 is Done";
    expect(queued({ on: [{ id: "NA-031", status: "Planning" }], dependencies: [], hold: reason })).toEqual({ kind: "queued", headline: "Waits on NA-031", detail: `Held: ${reason}` });
  });

  it("says a hold naming no ticket is the manager's", () => {
    expect(queued({ on: [], dependencies: [], hold: "one exclusive rewrite at a time" })).toEqual({ kind: "queued", headline: "Held by the manager", detail: "One exclusive rewrite at a time" });
  });

  it("lists several tickets, a ticket the tracker lacks by id alone, and both reasons", () => {
    const line = queued({ on: [{ id: "NA-024", status: "In Progress" }, { id: "NA-099", status: null }, { id: "NA-031", status: "Done" }], dependencies: ["NA-024"], hold: "after NA-099 and NA-031" });
    expect(line?.headline).toBe("Waits on NA-024, NA-099, NA-031");
    expect(line?.detail).toBe("Held: after NA-099 and NA-031");
  });

  it("counts a long list instead of naming it, whatever the statuses", () => {
    const ids = ["NA-001", "NA-002", "NA-003", "NA-004", "NA-005", "NA-006", "NA-007"];
    const line = queued({ on: ids.map((id) => ({ id, status: "Queued" })), dependencies: ids, hold: null });
    expect(line).toEqual({ kind: "queued", headline: "Waits on 7 tickets", detail: null });
    expect(queued({ on: ids.slice(0, 4).map((id) => ({ id, status: null })), dependencies: [], hold: "x" })?.headline).toBe("Waits on 4 tickets");
    expect(queued({ on: ids.slice(0, 3).map((id) => ({ id, status: null })), dependencies: [], hold: "x" })?.headline).toBe("Waits on NA-001, NA-002, NA-003");
  });

  it("says nothing for a queued ticket that waits on nothing, and a pause wins over a wait", () => {
    expect(queued(null)).toBeNull();
    expect(queued({ on: [{ id: "NA-031", status: "Planning" }], dependencies: ["NA-031"], hold: null }, { pause: { state: "paused", since: null, withoutHandoff: false, notStarted: false } })?.kind).toBe("pause");
  });

  type Slot = Omit<NonNullable<NonNullable<Card["queuedWait"]>["slot"]>, "managerRunning"> & { managerRunning?: boolean };
  const slotted = (slot: Slot) => queued({ on: [], dependencies: [], hold: null, slot: { managerRunning: true, ...slot } });

  it("says a startable ticket waits for an owner slot when every slot is taken, naming the running tickets (TR-142)", () => {
    expect(slotted({ running: ["TR-131", "TR-139", "TR-141"], cap: 3, startable: 1, threads: { current: 825, max: 2048 } })).toEqual({
      kind: "queued",
      headline: "Waits for an owner slot",
      detail: "3 of 3 owners running: TR-131, TR-139, TR-141",
    });
    // Over the cap (an owner of an unlisted ticket counts), one owner, threads unknown.
    expect(slotted({ running: ["TR-1", "TR-2"], cap: 1, startable: 2, threads: null })?.detail).toBe("2 of 1 owner running: TR-1, TR-2");
  });

  it("adds high threads to a full cap's line, and says threads when they alone hold it", () => {
    expect(slotted({ running: ["TR-1", "TR-2"], cap: 2, startable: 1, threads: { current: 1900, max: 2048 } })?.detail).toBe("2 of 2 owners running: TR-1, TR-2 · 1900 of 2048 threads in use");
    expect(slotted({ running: ["TR-1"], cap: 3, startable: 1, threads: { current: 1900, max: 2048 } })).toEqual({
      kind: "queued",
      headline: "Waits for host threads to free up",
      detail: "1900 of 2048 threads in use · 1 of 3 owners running",
    });
  });

  it("says a free slot, and that more tickets are ready than slots rather than guess which starts", () => {
    expect(slotted({ running: ["TR-1"], cap: 3, startable: 2, threads: { current: 100, max: 2048 } })).toEqual({
      kind: "queued",
      headline: "An owner slot is free: the manager starts it next",
      detail: "1 of 3 owners running",
    });
    expect(slotted({ running: [], cap: 1, startable: 1, threads: null })?.headline).toBe("An owner slot is free: the manager starts it next");
    expect(slotted({ running: ["TR-1", "TR-2"], cap: 3, startable: 3, threads: null })).toEqual({ kind: "queued", headline: "An owner slot is free", detail: "2 of 3 owners running · 3 ready for 1 slot" });
    expect(slotted({ running: [], cap: 2, startable: 3, threads: null })?.detail).toBe("0 of 2 owners running · 3 ready for 2 slots");
  });

  it("says no manager is running to fill a free slot rather than promise one, but a full cap or high threads still wait", () => {
    expect(slotted({ running: ["TR-1"], cap: 3, startable: 1, threads: null, managerRunning: false })).toEqual({
      kind: "queued",
      headline: "An owner slot is free: no manager is running to start it",
      detail: "1 of 3 owners running",
    });
    expect(slotted({ running: ["TR-1", "TR-2"], cap: 3, startable: 2, threads: null, managerRunning: false })?.detail).toBe("2 of 3 owners running · 2 ready for 1 slot");
    expect(slotted({ running: ["TR-1"], cap: 1, startable: 1, threads: null, managerRunning: false })?.headline).toBe("Waits for an owner slot");
    expect(slotted({ running: [], cap: 1, startable: 1, threads: { current: 1900, max: 2048 }, managerRunning: false })?.headline).toBe("Waits for host threads to free up");
  });

  it("puts a dependency or a hold before the slot, and a pause before both", () => {
    const slot = { running: ["TR-1"], cap: 1, startable: 1, threads: null, managerRunning: true };
    expect(queued({ on: [{ id: "NA-031", status: "Planning" }], dependencies: ["NA-031"], hold: null, slot })?.headline).toBe("Waits on NA-031");
    expect(queued({ on: [], dependencies: [], hold: "one rewrite at a time", slot })?.headline).toBe("Held by the manager");
    expect(slotted(slot)).toMatchObject({ headline: "Waits for an owner slot" });
    expect(queued({ on: [], dependencies: [], hold: null, slot }, { pause: { state: "paused", since: null, withoutHandoff: false, notStarted: false } })?.kind).toBe("pause");
  });

  it("is a queued child's own line, though its parent owner's status is not", () => {
    expect(queued({ on: [{ id: "NA-027.01", status: "Ready" }], dependencies: ["NA-027.01"], hold: null }, { parent: "NA-027", lastStatus: status })?.headline).toBe("Waits on NA-027.01");
  });
});
