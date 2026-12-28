/** Ticket cards for the render harness: each name is a fixture for `node tools/render.mjs ticket-card <name> <theme> <out.png>`. */
import { CardSchema, type Card } from "../../../shared/contracts";

export const PROJECT = "notes-app";

// Minutes before now, so the card's "running 5m" lines read the same whenever it is drawn.
export const AT = new Date(Date.now() - 5 * 60_000).toISOString();
export const owner = {
  id: "owner-1",
  title: "owner",
  status: "running",
  provider: "claude",
  model: "claude-sonnet-5-5",
  workspaceId: "wks_1",
  pendingPermissions: 0,
  updatedAt: AT,
  contextUsedTokens: 42_000,
  contextMaxTokens: 200_000,
};

export function card(parts: Record<string, unknown>): Card {
  return CardSchema.parse({
    id: "NA-027",
    title: "Sync conflicts",
    status: "In Progress",
    column: "working",
    labels: ["complexity-medium"],
    complexity: "medium",
    investigation: false,
    parent: null,
    children: [],
    acceptanceDone: 0,
    acceptanceTotal: 0,
    updatedAt: AT,
    owner,
    ownerElsewhere: null,
    lastStatus: { state: "working", text: "writing the sync tests", at: AT },
    stalled: false,
    stalledReason: null,
    decisions: [],
    subagents: [],
    ...parts,
  });
}

export const FIXTURES: Record<string, Card> = {
  default: card({}),
  "long-title": card({ title: "Make the offline sync of notes between the phone and the desktop resolve conflicts per paragraph instead of per note, and keep the edit history readable after a merge" }),
  "many-children": card({
    id: "NA-040",
    title: "Move the notes store to the new database",
    labels: ["complexity-high"],
    complexity: "high",
    children: Array.from({ length: 9 }, (_, index) => ({ id: `NA-04${index + 1}`, title: `Part ${index + 1} of the move`, status: index < 4 ? "Done" : index < 6 ? "In Progress" : "Queued" })),
    childrenWorking: 2,
    acceptanceDone: 4,
    acceptanceTotal: 9,
  }),
  parked: card({ title: "Export notes as Markdown", column: "parked", status: "In Progress", owner: null, pause: { state: "paused", since: AT, withoutHandoff: false } }),
  "running-task": card({
    title: "Fix the crash when a note has no title",
    activity: { text: "running tests", at: new Date().toISOString() },
    latestMilestone: { kind: "MILESTONE", time: AT, text: "reproduced the crash, writing the fix" },
    subagents: [{ ...owner, id: "impl-1", title: "handle notes without a title", role: "implementer", createdAt: AT, turnStartedAt: AT }],
  }),
  // The owner is between turns, waiting on its own background work (the line a mid-turn owner does not get).
  "waiting-command": card({
    title: "Speed up the notes search",
    owner: { ...owner, status: "idle" },
    backgroundWait: { kind: "command", what: "npm run build -- --watch", since: new Date(Date.now() - 12 * 60_000).toISOString(), more: 0 },
  }),
  "waiting-monitor": card({
    title: "Speed up the notes search",
    owner: { ...owner, status: "idle" },
    backgroundWait: { kind: "monitor", what: "until the index rebuild reports done", since: new Date(Date.now() - 12 * 60_000).toISOString(), more: 1 },
  }),
  empty: card({ title: "Untitled idea", status: "Queued", column: "queued", labels: [], complexity: null, owner: null, lastStatus: null, updatedAt: null }),
  error: card({ column: "stalled", owner: { ...owner, status: "closed" }, title: "Rename the notes folder setting", stalled: true, stalledReason: "The owner crashed twice in an hour; the plugin stopped restarting it.", lastStatus: { state: "failed", text: "could not read the tracker", at: AT } }),
};
