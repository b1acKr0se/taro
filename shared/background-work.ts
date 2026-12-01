/**
 * What an agent waits on in the background (a command it moved to the background, a Monitor), for its
 * ticket card. Paseo keeps this list itself (`agent.background_work.list.response`, items with a kind,
 * description, command and start time); when the daemon cannot be asked, the same list is read off the
 * agent's timeline: a command's (or a Monitor's) result says it moved to the background with an ID, and a
 * `task_notification` carrying that ID ends it. Pure.
 */
import { z } from "zod";

export const BackgroundWaitSchema = z.object({
  kind: z.enum(["command", "monitor", "task"]),
  /** The newest one's command or description, on one line. */
  what: z.string(),
  /** When the newest one started. */
  since: z.string(),
  /** How many others are running besides it. */
  more: z.number().int().min(0),
});
export type BackgroundWait = z.infer<typeof BackgroundWaitSchema>;

/** One item of Paseo's background work list, the fields read here. */
export interface BackgroundWorkItem {
  id: string;
  kind: string;
  description: string | null;
  command?: string;
  startedAt: string;
}

const WHAT_LIMIT = 90;

/** Heartbeats and watches the daemon itself keeps under an agent's id; they are not something the agent waits on. */
function keptByDaemon(item: BackgroundWorkItem): boolean {
  return item.id.startsWith("heartbeat:") || item.id.startsWith("daemon:");
}

function oneLine(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > WHAT_LIMIT ? `${flat.slice(0, WHAT_LIMIT - 1)}…` : flat;
}

function waitKind(kind: string): BackgroundWait["kind"] {
  return kind === "shell" ? "command" : kind === "monitor" ? "monitor" : "task";
}

/** The newest item as what the card says, counting the rest; null when nothing is running. */
export function backgroundWait(items: readonly BackgroundWorkItem[]): BackgroundWait | null {
  const running = items
    .filter((item) => !keptByDaemon(item))
    .sort((left, right) => Date.parse(right.startedAt) - Date.parse(left.startedAt));
  const newest = running[0];
  if (newest === undefined) return null;
  // A Monitor's command is a polling loop; what it waits for is in its description.
  const what = oneLine(newest.kind === "monitor" ? newest.description || newest.command || "" : newest.command || newest.description || "");
  return { kind: waitKind(newest.kind), what, since: newest.startedAt, more: running.length - 1 };
}

/** The fields of a timeline entry the fallback reads. */
export interface TimelineEntryLike {
  item: {
    type: string;
    name?: string;
    detail?: { type?: string; command?: string; output?: unknown; input?: { description?: unknown; command?: unknown } };
    metadata?: { taskId?: unknown };
  };
  timestamp: string;
}

// "moved to the background (ID: abc12)" and "running in background with ID: abc12".
const STARTED_IN_BACKGROUND = /(?:moved to the background \(ID: |running in (?:the )?background with ID: )([A-Za-z0-9_-]+)/;

/**
 * The same list from a timeline page, oldest first: a shell call whose result names a background ID is a
 * start, a task notification with that ID ends it. A start older than the page is missed, so this is
 * only the fallback.
 */
export function backgroundWorkFromTimeline(entries: readonly TimelineEntryLike[]): BackgroundWorkItem[] {
  const running = new Map<string, BackgroundWorkItem>();
  for (const { item, timestamp } of entries) {
    if (item.type !== "tool_call") continue;
    if (item.name === "task_notification") {
      const id = item.metadata?.taskId;
      if (typeof id === "string") running.delete(id);
      continue;
    }
    // A shell call or a Monitor: whichever result names a background ID started something.
    const detail = item.detail;
    const id = typeof detail?.output === "string" ? STARTED_IN_BACKGROUND.exec(detail.output)?.[1] : undefined;
    if (detail === undefined || id === undefined) continue;
    const monitor = item.name === "Monitor";
    const described = typeof detail.input?.description === "string" ? detail.input.description : null;
    const command = detail.command ?? (typeof detail.input?.command === "string" ? detail.input.command : "");
    running.set(id, { id, kind: monitor ? "monitor" : "shell", description: described, command: monitor ? "" : command, startedAt: timestamp });
  }
  return [...running.values()];
}
