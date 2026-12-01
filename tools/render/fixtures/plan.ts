/** Plans for the render harness: the plan card (`plan-card`) and the ticket's own view of it (`ticket-view`, "View plan"). */
import { TicketDetailSchema, type MockupsView, type TicketDetailView } from "../../../shared/contracts";
import { parseMockups } from "../../../shared/mockups";
import { parsePlan } from "../../../shared/plan";
import { StoredDecisionSchema, type StoredDecision } from "../../../shared/state";
import { AT, PROJECT } from "./ticket-card";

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

// A high plan: choices carry their default, and the parts are child tickets.
const LONG_PLAN = `## Goal
Search the notes as you type, with results in under a second on 10,000 notes.

## Choices I made
- Index the titles and bodies in the background — default: rebuild the index at start — a search then never reads every note.
- Show at most 20 matches — default: newest first — a longer list is not read.
- Highlight the matched words in each note's first line — default: bold — the reader sees why it matched.
- Remember the last search when the app reopens — default: on — a long list of notes is not rebuilt by hand.

## What you'll see
- A search box above the notes list; the list narrows as you type.
- A "No notes match" line when nothing is found.

## Out of scope
- Searching inside attachments.

## Parts
- NA-036 — build the index — M — depends on: none
- NA-037 — draw the search box and results — M — depends on: NA-036
- NA-038 — remember the last search — S — depends on: NA-037

## Risks
- The index grows with the notes — it is rebuilt from the notes at start, never stored.

## How I'll prove it
- A screenshot of the list narrowed to three notes, in light and dark.
- A test on 10,000 notes that answers in under a second.

## Size
High: three children, one independent review each; about 5 hours.`;

// A plan as a page (TR-311): a Summary, What you'll see screen by screen with one image per state, a choice the user answered.
const PAGE_PLAN = `## Goal
Find a note as you type

## Summary
A search box above the notes list narrows it with every letter. Results come back in under a second on 10,000 notes, newest first, and a line says so when nothing matches.

## What you'll see
### The notes list
A search box sits above the list; the list narrows as you type and the matched words are bold.
- mockup-search-before-phone.png — Today: the whole list, no search
- mockup-search-after-phone.png — After: the box above the list, three notes left

### Nothing found
When no note matches, the list gives way to one line saying so, with the search kept.
- mockup-search-empty-phone.png — After: "No notes match" under the box

## Choices I made
- Index the titles and bodies in the background — a search then never reads every note.
- Show at most 20 matches, newest first — a longer list is not read — your answer.

## Out of scope
- Searching inside attachments.

## How I'll prove it
- A screenshot of the list narrowed to three notes, in light and dark.
- A test on 10,000 notes that answers in under a second.

## Size
Medium: one independent review; about 2 hours.`;

/** A drawn stand-in for a phone mockup, as an inline image so the harness needs no file: a list of `rows` notes under a bar labelled `label` (Latin-1 only, for `btoa`). */
function phoneMockup(label: string, rows: number): string {
  const lines = Array.from({ length: rows }, (_, index) => `<rect x="24" y="${170 + index * 96}" width="342" height="80" rx="10" fill="#e8e8ea"/><rect x="40" y="${186 + index * 96}" width="${180 + ((index * 37) % 120)}" height="14" rx="4" fill="#9a9aa2"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="390" height="844" viewBox="0 0 390 844"><rect width="390" height="844" fill="#fafafa"/><rect x="24" y="40" width="342" height="44" rx="8" fill="#ffffff" stroke="#c8c8cc"/><text x="40" y="68" font-family="sans-serif" font-size="16" fill="#555">${label}</text><text x="24" y="140" font-family="sans-serif" font-size="20" font-weight="700" fill="#222">Notes</text>${lines}</svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

/** Each fixture image's picture: the states of the search, by file name. */
const PAGE_IMAGES: Record<string, string> = {
  "mockup-search-before-phone.png": phoneMockup("", 6),
  "mockup-search-after-phone.png": phoneMockup("tri", 3),
  "mockup-search-empty-phone.png": phoneMockup("zzz: No notes match", 0),
};

/** The plan's mockups as the daemon judges them, each pointing at its drawn stand-in; null for a plan without images. */
function mockupsOf(plan: string, images: Record<string, string>): MockupsView | null {
  const section = parseMockups(parsePlan(plan)).section;
  if (section === null) return null;
  return { images: section.images.map((image) => ({ ...image, present: images[image.file] !== undefined, path: images[image.file] ?? "" })), none: section.none, missing: [] };
}

export const PLANS: Record<string, { plan: string; previous?: string; complexity?: string; images?: Record<string, string> }> = {
  default: { plan: PLAN },
  long: { plan: LONG_PLAN, complexity: "high" },
  // A plan asked again after the user asked for changes: what differs from the first is marked.
  page: { plan: PAGE_PLAN, images: PAGE_IMAGES },
  // A page plan asked again: its Summary and the Nothing found screen are new or changed since the first.
  "page-changed": {
    plan: PAGE_PLAN,
    images: PAGE_IMAGES,
    previous: PAGE_PLAN.replace(", and a line says so when nothing matches", "").replace(/\n### Nothing found\n[^#]*/, "\n"),
  },
  "changed-since-last": { plan: PLAN, previous: PLAN.replace("at most 20 matches", "at most 50 matches").replace("- Searching inside attachments.", "- Searching inside attachments.\n- Fuzzy matching.") },
};

export function decision(): StoredDecision {
  return StoredDecisionSchema.parse({
    id: "scope-approval",
    question: `Approve the plan for ${TICKET}?`,
    why: "The plan is below; approving starts the build.",
    blocking: true,
    options: [{ label: "Approve", prompt: `Approve the plan for ${TICKET}` }],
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

/** A finished delivery's summary, for the Accept card. */
const FINAL = `FINAL ${AT} — Search box above the notes list; results in under a second on 10,000 notes.

## What changed
- A search box narrows the notes list as you type.`;

/**
 * The ticket at delivery, for the Accept card: a low ticket built before its plan was asked, so the card
 * shows the plan under the delivery summary.
 */
export function delivered(name: string): TicketDetailView {
  return { ...detail(name), status: "Awaiting acceptance", labels: ["complexity-low"], finalSummary: FINAL };
}

export function detail(name: string): TicketDetailView {
  const fixture = PLANS[name];
  if (!fixture) throw new Error(`no plan fixture ${name}`);
  return TicketDetailSchema.parse({
    id: TICKET,
    title: "Speed up the notes search",
    status: "Planning",
    labels: [`complexity-${fixture.complexity ?? "medium"}`],
    description: "Searching a long list of notes is slow.",
    acceptanceCriteria: [],
    plan: fixture.plan,
    notes: null,
    finalSummary: null,
    dependencies: [],
    children: [],
    previousPlan: fixture.previous === undefined ? null : { plan: fixture.previous, at: AT, kind: "changes requested" },
    mockups: mockupsOf(fixture.plan, fixture.images ?? {}),
  });
}
