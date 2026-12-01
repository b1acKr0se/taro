/** Plans for the render harness: the plan card (`plan-card`) and the ticket's own view of it (`ticket-view`, "View plan"). */
import { TicketDetailSchema, type TicketDetailView } from "../../../shared/contracts";
import { StoredDecisionSchema, type StoredDecision } from "../../../shared/state";
import { AT } from "./ticket-card";
import { PROJECT } from "./board";

export const TICKET = "NA-031";

const PLAN = `## Goal
Search the notes as you type, with results in under a second on 10,000 notes.

## Choices I made
- Index the titles and bodies in the background — a search then never reads every note.
- Show at most 20 matches, newest first — a longer list is not read.

## What you'll see
- A search box above the notes list; the list narrows as you type.
- A "No notes match" line when nothing is found.

## Out of scope
- Searching inside attachments.

## How I'll prove it
- A screenshot of the list narrowed to three notes, in light and dark.
- A test on 10,000 notes that answers in under a second.

## Size
Medium: one independent review; about 2 hours.`;

const LONG_PLAN = `${PLAN.replace("## Out of scope", `- Highlight the matched words in each note's first line — the reader sees why it matched.
- Remember the last search when the app reopens — a long list of notes is not rebuilt by hand.

## Out of scope`)}

## Parts
- NA-031.1 — build the index — M — depends on: none
- NA-031.2 — draw the search box and results — M — depends on: NA-031.1
- NA-031.3 — remember the last search — S — depends on: NA-031.2

## Risks
- The index grows with the notes — it is rebuilt from the notes at start, never stored.`;

export const PLANS: Record<string, { plan: string; previous?: string }> = {
  default: { plan: PLAN },
  long: { plan: LONG_PLAN },
  // A plan asked again after the user asked for changes: what differs from the first is marked.
  "changed-since-last": { plan: PLAN, previous: PLAN.replace("at most 20 matches", "at most 50 matches").replace("- Searching inside attachments.", "- Searching inside attachments.\n- Fuzzy matching.") },
};

export function decision(): StoredDecision {
  return StoredDecisionSchema.parse({
    id: "scope-approval",
    question: `Approve the plan for ${TICKET}?`,
    why: "",
    blocking: true,
    options: [
      { label: "Approve", prompt: "Approve the plan" },
      { label: "Request changes", prompt: "Request changes to the plan" },
    ],
    recommended: "Approve",
    key: `owner-1:scope-approval`,
    project: PROJECT,
    ticket: TICKET,
    agentId: "owner-1",
    agentRole: "owner",
    agentTitle: "owner",
    askedAt: AT,
    status: "open",
  });
}

export function detail(name: string): TicketDetailView {
  const fixture = PLANS[name];
  if (!fixture) throw new Error(`no plan fixture ${name}`);
  return TicketDetailSchema.parse({
    id: TICKET,
    title: "Speed up the notes search",
    status: "Planning",
    labels: ["complexity-medium"],
    description: "Searching a long list of notes is slow.",
    acceptanceCriteria: [],
    plan: fixture.plan,
    notes: null,
    finalSummary: null,
    dependencies: [],
    children: [],
    previousPlan: fixture.previous === undefined ? null : { plan: fixture.previous, at: AT, kind: "changes requested" },
  });
}
