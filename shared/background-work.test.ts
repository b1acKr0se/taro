/** What an agent waits on in the background (TR-306): Paseo's list as the card says it, and the timeline fallback. */
import { describe, expect, it } from "vitest";

import { backgroundWait, backgroundWorkFromTimeline, type BackgroundWorkItem, type TimelineEntryLike } from "./background-work";

const item = (parts: Partial<BackgroundWorkItem>): BackgroundWorkItem => ({ id: "b1", kind: "shell", description: null, startedAt: "2026-01-01T11:00:00Z", ...parts });

describe("backgroundWait", () => {
  it("is null when nothing runs", () => {
    expect(backgroundWait([])).toBeNull();
  });

  it("names a command, its start and none more", () => {
    expect(backgroundWait([item({ command: "npm test" })])).toEqual({ kind: "command", what: "npm test", since: "2026-01-01T11:00:00Z", more: 0 });
  });

  it("names a monitor by its description", () => {
    expect(backgroundWait([item({ kind: "monitor", description: "daemon log shows idle compaction" })])).toMatchObject({ kind: "monitor", what: "daemon log shows idle compaction" });
  });

  it("says what a monitor waits for, not its polling loop", () => {
    expect(backgroundWait([item({ kind: "monitor", command: "until [ -f /tmp/x ]; do sleep 5; done", description: "Wait for marker file" })])).toMatchObject({ what: "Wait for marker file" });
  });

  it("calls any other kind a task", () => {
    expect(backgroundWait([item({ kind: "other", description: "remote job" })])).toMatchObject({ kind: "task", what: "remote job" });
  });

  it("names the newest and counts the rest", () => {
    const wait = backgroundWait([item({ id: "old", command: "sleep 9" }), item({ id: "new", command: "npm test", startedAt: "2026-01-01T11:30:00Z" })]);
    expect(wait).toMatchObject({ what: "npm test", since: "2026-01-01T11:30:00Z", more: 1 });
  });

  it("ignores what the daemon itself keeps", () => {
    expect(backgroundWait([item({ id: "heartbeat:1", kind: "other" }), item({ id: "daemon:change-request-watch:7", kind: "other" })])).toBeNull();
  });

  it("puts a long command on one short line", () => {
    const what = backgroundWait([item({ command: `echo\n  ${"x".repeat(200)}` })])?.what ?? "";
    expect(what.includes("\n")).toBe(false);
    expect(what.length).toBeLessThanOrEqual(90);
    expect(what.endsWith("…")).toBe(true);
  });
});

function shell(command: string, output: string, timestamp: string): TimelineEntryLike {
  return { item: { type: "tool_call", name: "Bash", detail: { type: "shell", command, output } }, timestamp };
}
const ended = (taskId: string, timestamp: string): TimelineEntryLike => ({ item: { type: "tool_call", name: "task_notification", metadata: { taskId } }, timestamp });

describe("backgroundWorkFromTimeline", () => {
  const moved = "Command did not complete within its 120s timeout and was moved to the background (ID: bzzbf6ipk). Output is being written to: /tmp/x.output.";

  it("shows a command moved to the background", () => {
    expect(backgroundWorkFromTimeline([shell("npm test", moved, "2026-01-01T11:00:00Z")])).toEqual([
      { id: "bzzbf6ipk", kind: "shell", description: null, command: "npm test", startedAt: "2026-01-01T11:00:00Z" },
    ]);
  });

  it("shows a command started in the background", () => {
    expect(backgroundWorkFromTimeline([shell("sleep 60", "Command running in background with ID: b2", "2026-01-01T11:00:00Z")]).map((work) => work.id)).toEqual(["b2"]);
  });

  it("drops it once its notification arrives, and only that one", () => {
    const entries = [shell("a", moved, "2026-01-01T11:00:00Z"), shell("b", "running in background with ID: b2", "2026-01-01T11:01:00Z"), ended("bzzbf6ipk", "2026-01-01T11:02:00Z")];
    expect(backgroundWorkFromTimeline(entries).map((work) => work.id)).toEqual(["b2"]);
  });

  // The text a Monitor's result carries was not observed; it is assumed to name its task ID as a command's does.
  it("shows a monitor whose result names a background ID, by its description", () => {
    const monitor: TimelineEntryLike = { item: { type: "tool_call", name: "Monitor", detail: { type: "unknown", input: { description: "daemon log shows idle compaction" }, output: "Monitor running in background with ID: m1" } }, timestamp: "2026-01-01T11:00:00Z" };
    const [work] = backgroundWorkFromTimeline([monitor]);
    expect(work).toMatchObject({ id: "m1", kind: "monitor", description: "daemon log shows idle compaction" });
    expect(backgroundWait(backgroundWorkFromTimeline([monitor]))).toMatchObject({ kind: "monitor", what: "daemon log shows idle compaction" });
    expect(backgroundWorkFromTimeline([monitor, ended("m1", "2026-01-01T11:05:00Z")])).toEqual([]);
  });

  it("ignores an ordinary command", () => {
    expect(backgroundWorkFromTimeline([shell("ls", "a\nb", "2026-01-01T11:00:00Z")])).toEqual([]);
  });
});
