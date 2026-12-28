/** Boards for the render harness: `node tools/render.mjs board <name> <theme> <out.png>`. Cards come from the ticket-card builder. */
import { BoardSchema, type Board } from "../../../shared/contracts";
import { ProjectConfigSchema } from "../../../shared/project";
import { decision } from "./plan";
import { AT, PROJECT, card, owner } from "./ticket-card";

export { PROJECT };

export const SUMMARY = {
  config: ProjectConfigSchema.parse({
    schemaVersion: 1,
    project: PROJECT,
    paseoProjectId: "proj_1",
    repoPath: "/home/user/notes-app",
    baseBranch: "main",
    ticketPrefix: "NA",
    manager: { model: "claude/claude-opus-5-5" },
    owner: { model: "claude/claude-sonnet-5-5" },
  }),
  manager: null,
  trackerSyncProblem: null,
  needsYou: 0,
  askStart: false,
  newProjectPending: false,
  hidden: false,
};

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

function board(cards: ReturnType<typeof card>[]): Board {
  const totals: Record<string, number> = { "needs-you": 0, working: 0, stalled: 0, queued: 0, parked: 0, done: 0 };
  for (const one of cards) totals[one.column] = (totals[one.column] ?? 0) + 1;
  return BoardSchema.parse({ project: PROJECT, cards, managerDecisions: [], suggestions: [], headroom: null, alerts: [], loadedAt: AT, totals });
}

export const FIXTURES: Record<string, Board> = {
  default: board([
    card({ id: "NA-031", title: "Speed up the notes search", status: "Planning", column: "needs-you", labels: ["complexity-medium"], decisions: [decision()] }),
    card({ id: "NA-036", title: "Speed up the notes index", column: "working", owner: { ...owner, status: "idle" }, backgroundWait: { kind: "command", what: "npm run build -- --watch", since: ago(12), more: 0 } }),
    card({ id: "NA-032", title: "Export notes as Markdown", column: "working", activity: { text: "running tests", at: ago(0) } }),
    card({ id: "NA-033", title: "Rename the notes folder setting", column: "stalled", owner: { ...owner, status: "closed" }, stalled: true, stalledReason: "The owner crashed twice in an hour; the plugin stopped restarting it." }),
    card({ id: "NA-034", title: "Add a dark theme to the editor", status: "Queued", column: "queued", owner: null, lastStatus: null }),
    card({ id: "NA-035", title: "Fix the crash when a note has no title", status: "Queued", column: "queued", owner: null, lastStatus: null }),
    card({ id: "NA-030", title: "Sync notes between the phone and the desktop", status: "Done", column: "done", owner: null, lastStatus: null }),
  ]),
  empty: board([]),
  "long-titles": board(
    Array.from({ length: 6 }, (_, index) =>
      card({ id: `NA-0${40 + index}`, title: "Make the offline sync of notes between the phone and the desktop resolve conflicts per paragraph instead of per note", column: index < 3 ? "working" : "queued", status: index < 3 ? "In Progress" : "Queued", owner: index < 3 ? owner : null }),
    ),
  ),
};
